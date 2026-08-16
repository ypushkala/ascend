import { resolveDonationConflict } from "../../src/engine/conflictEngine";
import type { DonationClaimEvent } from "../../src/engine/types";

const EXPECTED_PICKUP = new Date("2026-08-16T12:00:00.000Z");

function claim(overrides: Partial<DonationClaimEvent>): DonationClaimEvent {
  return {
    eventId: "e1",
    donationId: "d1",
    volunteerId: "v1",
    pickupTime: EXPECTED_PICKUP,
    source: "mobile",
    timestamp: new Date("2026-08-16T11:00:00.000Z"),
    ...overrides,
  };
}

describe("resolveDonationConflict", () => {
  it("returns no_claims style result when there are no candidate events", () => {
    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [],
    });

    expect(result.winningEventId).toBeNull();
    expect(result.winningVolunteerId).toBeNull();
    expect(result.decidingFactor).toBe("none");
    expect(result.evidence).toEqual([]);
  });

  it("ignores events without a volunteerId (e.g. donation-posting events)", () => {
    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [
        claim({ eventId: "post-1", volunteerId: undefined }),
        claim({ eventId: "e1", volunteerId: "v1" }),
      ],
    });

    expect(result.winningEventId).toBe("e1");
    expect(result.evidence).toHaveLength(1);
  });

  it("assigns the only candidate without contention", () => {
    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [claim({ eventId: "e1", volunteerId: "v1" })],
    });

    expect(result.winningEventId).toBe("e1");
    expect(result.winningVolunteerId).toBe("v1");
    expect(result.decidingFactor).toBe("none");
  });

  it("resolves two volunteers claiming the same donation by temporal proximity", () => {
    const closer = claim({
      eventId: "e-close",
      volunteerId: "v-close",
      pickupTime: new Date("2026-08-16T12:05:00.000Z"), // 5 min away
    });
    const farther = claim({
      eventId: "e-far",
      volunteerId: "v-far",
      pickupTime: new Date("2026-08-16T13:00:00.000Z"), // 1 hr away
    });

    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [farther, closer],
    });

    expect(result.winningEventId).toBe("e-close");
    expect(result.decidingFactor).toBe("temporal_proximity");
  });

  it("falls back to source reliability when temporal proximity is tied (mobile > web > partner)", () => {
    const web = claim({ eventId: "e-web", volunteerId: "v-web", source: "web" });
    const mobile = claim({ eventId: "e-mobile", volunteerId: "v-mobile", source: "mobile" });
    const partner = claim({ eventId: "e-partner", volunteerId: "v-partner", source: "partner" });

    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [partner, web, mobile],
    });

    expect(result.winningEventId).toBe("e-mobile");
    expect(result.decidingFactor).toBe("source_reliability");
  });

  it("falls back to event timestamp when proximity and source are tied (earliest wins)", () => {
    const later = claim({
      eventId: "e-later",
      volunteerId: "v-later",
      timestamp: new Date("2026-08-16T11:30:00.000Z"),
    });
    const earlier = claim({
      eventId: "e-earlier",
      volunteerId: "v-earlier",
      timestamp: new Date("2026-08-16T11:00:00.000Z"),
    });

    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [later, earlier],
    });

    expect(result.winningEventId).toBe("e-earlier");
    expect(result.decidingFactor).toBe("event_timestamp");
  });

  it("falls back to eventId as the final deterministic tie-breaker on a complete tie", () => {
    const b = claim({ eventId: "e-b", volunteerId: "v-b" });
    const a = claim({ eventId: "e-a", volunteerId: "v-a" });

    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [b, a],
    });

    expect(result.winningEventId).toBe("e-a");
    expect(result.decidingFactor).toBe("event_id");
  });

  it("is deterministic and order-independent (handles out-of-order and late events identically)", () => {
    const events = [
      claim({ eventId: "e1", volunteerId: "v1", pickupTime: new Date("2026-08-16T12:10:00.000Z") }),
      claim({ eventId: "e2", volunteerId: "v2", pickupTime: new Date("2026-08-16T12:02:00.000Z") }),
      claim({ eventId: "e3", volunteerId: "v3", pickupTime: new Date("2026-08-16T12:30:00.000Z") }),
    ];

    const inOrder = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events,
    });

    const shuffled = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [...events].reverse(),
    });

    expect(inOrder.winningEventId).toBe("e2");
    expect(shuffled).toEqual(inOrder);
  });

  it("does not change the winner when a late-arriving, strictly worse claim is added (donation already assigned)", () => {
    const winner = claim({ eventId: "e-winner", volunteerId: "v-winner", pickupTime: EXPECTED_PICKUP });

    const before = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [winner],
    });

    const lateWorseClaim = claim({
      eventId: "e-late",
      volunteerId: "v-late",
      pickupTime: new Date("2026-08-16T15:00:00.000Z"),
      timestamp: new Date("2026-08-16T14:00:00.000Z"),
    });

    const after = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [winner, lateWorseClaim],
    });

    expect(before.winningEventId).toBe("e-winner");
    expect(after.winningEventId).toBe("e-winner");
  });

  it("re-resolves deterministically to a better late event, and replaying the same set reproduces it", () => {
    const first = claim({
      eventId: "e-first",
      volunteerId: "v-first",
      pickupTime: new Date("2026-08-16T12:20:00.000Z"),
      timestamp: new Date("2026-08-16T10:00:00.000Z"),
    });
    const betterLate = claim({
      eventId: "e-better-late",
      volunteerId: "v-better",
      pickupTime: new Date("2026-08-16T12:01:00.000Z"),
      timestamp: new Date("2026-08-16T13:00:00.000Z"),
    });

    const replayed = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [first, betterLate],
    });
    const replayedAgain = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [first, betterLate],
    });

    expect(replayed.winningEventId).toBe("e-better-late");
    expect(replayedAgain).toEqual(replayed);
  });

  it("handles repeated claims from the same volunteer as independent candidate events", () => {
    const retry1 = claim({
      eventId: "e-retry-1",
      volunteerId: "v1",
      timestamp: new Date("2026-08-16T11:00:00.000Z"),
    });
    const retry2 = claim({
      eventId: "e-retry-2",
      volunteerId: "v1",
      timestamp: new Date("2026-08-16T11:05:00.000Z"),
    });

    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [retry2, retry1],
    });

    expect(result.winningVolunteerId).toBe("v1");
    expect(result.winningEventId).toBe("e-retry-1");
    expect(result.evidence).toHaveLength(2);
  });

  it("only evaluates events belonging to the given donationId", () => {
    const otherDonation = claim({ eventId: "e-other", donationId: "d2", volunteerId: "v-other" });
    const thisDonation = claim({ eventId: "e-this", donationId: "d1", volunteerId: "v-this" });

    const result = resolveDonationConflict({
      donationId: "d1",
      expectedPickupTime: EXPECTED_PICKUP,
      events: [otherDonation, thisDonation],
    });

    expect(result.winningEventId).toBe("e-this");
    expect(result.evidence).toHaveLength(1);
  });
});
