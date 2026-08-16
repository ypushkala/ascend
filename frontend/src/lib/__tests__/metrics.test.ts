import { describe, expect, it } from "vitest";
import {
  buildEvidenceIndex,
  countAssignedVolunteers,
  countOpenConflicts,
  deriveDonationSource,
  deriveEventsPerSecond,
  donationStatusLabel,
  isContested,
  isPossiblyTruncated,
} from "../metrics";

describe("isContested", () => {
  it("is false only when decidingFactor is none", () => {
    expect(isContested({ decidingFactor: "none" })).toBe(false);
    expect(isContested({ decidingFactor: "temporal_proximity" })).toBe(true);
  });
});

describe("countAssignedVolunteers", () => {
  it("counts only assigned volunteers", () => {
    expect(
      countAssignedVolunteers([{ status: "assigned" }, { status: "available" }, { status: "assigned" }])
    ).toBe(2);
  });
});

describe("countOpenConflicts", () => {
  it("counts donations whose current winner beat a competitor", () => {
    expect(
      countOpenConflicts([{ decidingFactor: "none" }, { decidingFactor: "source_reliability" }, { decidingFactor: "event_id" }])
    ).toBe(2);
  });
});

describe("isPossiblyTruncated", () => {
  it("flags when the fetched page hit the limit", () => {
    expect(isPossiblyTruncated(new Array(100), 100)).toBe(true);
    expect(isPossiblyTruncated(new Array(99), 100)).toBe(false);
  });
});

describe("deriveEventsPerSecond", () => {
  const now = Date.parse("2026-08-16T10:00:00.000Z");

  it("returns null when there are no entries at all", () => {
    expect(deriveEventsPerSecond([], 60, now)).toBeNull();
  });

  it("returns 0 when entries exist but none fall in the window", () => {
    expect(deriveEventsPerSecond([{ timestamp: "2026-08-16T09:00:00.000Z" }], 60, now)).toBe(0);
  });

  it("computes rate from entries within the trailing window", () => {
    const entries = [
      { timestamp: new Date(now - 10_000).toISOString() },
      { timestamp: new Date(now - 20_000).toISOString() },
      { timestamp: new Date(now - 120_000).toISOString() }, // outside a 60s window
    ];
    expect(deriveEventsPerSecond(entries, 60, now)).toBeCloseTo(2 / 60);
  });
});

describe("buildEvidenceIndex / deriveDonationSource", () => {
  it("indexes evidence by eventId and looks up a donation's winning source", () => {
    const index = buildEvidenceIndex([
      {
        evidence: [
          { eventId: "e1", volunteerId: "v1", source: "mobile", pickupTime: "t", timestamp: "t" },
          { eventId: "e2", volunteerId: "v2", source: "web", pickupTime: "t", timestamp: "t" },
        ],
      },
    ]);

    expect(deriveDonationSource({ assignedEventId: "e2" }, index)).toBe("web");
    expect(deriveDonationSource({ assignedEventId: "missing" }, index)).toBeNull();
    expect(deriveDonationSource({ assignedEventId: null }, index)).toBeNull();
  });
});

describe("donationStatusLabel", () => {
  it("maps unclaimed to Awaiting volunteer", () => {
    expect(donationStatusLabel({ status: "unclaimed", decidingFactor: "none" })).toBe("Awaiting volunteer");
  });

  it("maps uncontested assignment to Assigned", () => {
    expect(donationStatusLabel({ status: "assigned", decidingFactor: "none" })).toBe("Assigned");
  });

  it("maps a contested-but-resolved assignment to Reconciled", () => {
    expect(donationStatusLabel({ status: "assigned", decidingFactor: "event_timestamp" })).toBe("Reconciled");
  });
});
