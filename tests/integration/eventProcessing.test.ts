import request from "supertest";
import type { Express } from "express";
import { createApp } from "../../src/app";
import { EventModel } from "../../src/models/Event";
import { DonationStateModel } from "../../src/models/DonationState";
import { VolunteerStateModel } from "../../src/models/VolunteerState";
import { AuditLogModel } from "../../src/models/AuditLog";
import { connectTestDb, disconnectTestDb } from "../helpers/testDb";
import { loadFixture } from "../helpers/fixtures";

let app: Express;

beforeAll(async () => {
  await connectTestDb();
  app = createApp();
});

afterEach(async () => {
  await Promise.all([
    EventModel.deleteMany({}),
    DonationStateModel.deleteMany({}),
    VolunteerStateModel.deleteMany({}),
    AuditLogModel.deleteMany({}),
  ]);
});

afterAll(async () => {
  await disconnectTestDb();
});

async function postAll(events: ReturnType<typeof loadFixture>) {
  for (const event of events) {
    const response = await request(app).post("/events").send(event);
    expect(response.status).toBe(201);
  }
}

describe("live event processing -> donation/volunteer state", () => {
  it("assigns the sole claiming volunteer to a donation (basic assignment)", async () => {
    await postAll(loadFixture("01-basic-assignment"));

    const donation = await DonationStateModel.findOne({ donationId: "d-basic-1" });
    expect(donation?.status).toBe("assigned");
    expect(donation?.assignedVolunteerId).toBe("v-basic-1");
    expect(donation?.assignedEventId).toBe("basic-e2");

    const volunteer = await VolunteerStateModel.findOne({ volunteerId: "v-basic-1" });
    expect(volunteer?.status).toBe("assigned");
    expect(volunteer?.assignedDonationIds).toEqual(["d-basic-1"]);
  });

  it("enforces exactly one active volunteer per donation and records the losing claim without assigning it", async () => {
    await postAll(loadFixture("03-two-volunteers-competing"));

    const donation = await DonationStateModel.findOne({ donationId: "d-compete-1" });
    expect(donation?.status).toBe("assigned");
    expect(donation?.assignedVolunteerId).toBe("v-compete-b");

    const winner = await VolunteerStateModel.findOne({ volunteerId: "v-compete-b" });
    expect(winner?.assignedDonationIds).toEqual(["d-compete-1"]);

    const loser = await VolunteerStateModel.findOne({ volunteerId: "v-compete-a" });
    expect(loser?.status).toBe("available");
    expect(loser?.assignedDonationIds).toEqual([]);
  });

  it("recomputes state correctly as competing events arrive one at a time (repeated events over the donation's lifetime)", async () => {
    const [founding, claimA, claimB] = loadFixture("03-two-volunteers-competing");

    await request(app).post("/events").send(founding).expect(201);
    let donation = await DonationStateModel.findOne({ donationId: "d-compete-1" });
    expect(donation?.status).toBe("unclaimed");
    expect(donation?.assignedVolunteerId).toBeNull();

    await request(app).post("/events").send(claimA).expect(201);
    donation = await DonationStateModel.findOne({ donationId: "d-compete-1" });
    expect(donation?.assignedVolunteerId).toBe("v-compete-a");

    await request(app).post("/events").send(claimB).expect(201);
    donation = await DonationStateModel.findOne({ donationId: "d-compete-1" });
    expect(donation?.assignedVolunteerId).toBe("v-compete-b");

    const previousWinner = await VolunteerStateModel.findOne({ volunteerId: "v-compete-a" });
    expect(previousWinner?.assignedDonationIds).toEqual([]);
  });

  it("resolves out-of-order events deterministically once all events are known", async () => {
    await postAll(loadFixture("04-out-of-order-events"));

    const donation = await DonationStateModel.findOne({ donationId: "d-outoforder-1" });
    expect(donation?.assignedVolunteerId).toBe("v-ooo-1");
    expect(donation?.assignedEventId).toBe("ooo-e2");
  });

  it("still records a VolunteerState for a claimant who never wins even momentarily", async () => {
    // v-compete-b already wins after fixture 03's three events. A fourth,
    // strictly-worse claim from a brand-new volunteer never becomes the
    // winner at any point in its processing, unlike v-compete-a (which wins
    // briefly before being displaced). This exercises the O(1)-per-event
    // VolunteerState update path for a volunteer who is never "affected".
    await postAll(loadFixture("03-two-volunteers-competing"));
    await request(app)
      .post("/events")
      .send({
        eventId: "compete-e4",
        donationId: "d-compete-1",
        volunteerId: "v-compete-c",
        pickupTime: "2026-08-16T13:00:00.000Z",
        location: { lat: 37.7749, lng: -122.4194 },
        source: "partner",
        timestamp: "2026-08-16T09:20:00.000Z",
      })
      .expect(201);

    const donation = await DonationStateModel.findOne({ donationId: "d-compete-1" });
    expect(donation?.assignedVolunteerId).toBe("v-compete-b");

    const neverWon = await VolunteerStateModel.findOne({ volunteerId: "v-compete-c" });
    expect(neverWon).not.toBeNull();
    expect(neverWon?.status).toBe("available");
    expect(neverWon?.assignedDonationIds).toEqual([]);
  });

  it("processes many concurrent claims on the same donation without lost updates or write-conflict errors", async () => {
    const foundingEvent = {
      eventId: "concurrent-e0",
      donationId: "d-concurrent-1",
      pickupTime: "2026-08-16T12:00:00.000Z",
      location: { lat: 37.7749, lng: -122.4194 },
      source: "web",
      timestamp: "2026-08-16T09:00:00.000Z",
    };
    await request(app).post("/events").send(foundingEvent).expect(201);

    const claimCount = 15;
    const claims = Array.from({ length: claimCount }, (_, i) => ({
      eventId: `concurrent-e${i + 1}`,
      donationId: "d-concurrent-1",
      volunteerId: `v-concurrent-${i}`,
      // Claim i=7 is closest to the 12:00 expected pickup; every other claim
      // is farther away, so there is exactly one deterministic winner.
      pickupTime: new Date(Date.parse("2026-08-16T12:00:00.000Z") + Math.abs(i - 7) * 60_000).toISOString(),
      location: { lat: 37.7749, lng: -122.4194 },
      source: "mobile",
      timestamp: new Date(Date.parse("2026-08-16T09:00:00.000Z") + i * 1000).toISOString(),
    }));

    // Fire every claim concurrently against the same donation — this is
    // exactly the pattern that caused MongoDB write-conflict retries (and,
    // before the per-donation lock, could race to compute stale decisions).
    const responses = await Promise.all(claims.map((claim) => request(app).post("/events").send(claim)));
    expect(responses.every((r) => r.status === 201)).toBe(true);

    const donation = await DonationStateModel.findOne({ donationId: "d-concurrent-1" });
    expect(donation?.assignedVolunteerId).toBe("v-concurrent-7");

    const auditCount = await AuditLogModel.countDocuments({ donationId: "d-concurrent-1" });
    expect(auditCount).toBe(claimCount + 1); // one per claim + the founding event

    const winner = await VolunteerStateModel.findOne({ volunteerId: "v-concurrent-7" });
    expect(winner?.assignedDonationIds).toEqual(["d-concurrent-1"]);

    for (let i = 0; i < claimCount; i++) {
      if (i === 7) continue;
      const loser = await VolunteerStateModel.findOne({ volunteerId: `v-concurrent-${i}` });
      expect(loser?.assignedDonationIds).toEqual([]);
    }
  });
});
