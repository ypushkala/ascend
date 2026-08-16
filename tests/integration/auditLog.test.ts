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

describe("audit logging", () => {
  it("writes one audit entry per ingested event, identifying evidence, resolution, decision, and timestamp", async () => {
    const [founding, claimA, claimB] = loadFixture("03-two-volunteers-competing");

    await request(app).post("/events").send(founding).expect(201);
    await request(app).post("/events").send(claimA).expect(201);
    await request(app).post("/events").send(claimB).expect(201);

    const entries = await AuditLogModel.find({ donationId: "d-compete-1" }).sort({ eventId: 1 });
    expect(entries).toHaveLength(3);

    const finalEntry = entries.find((e) => e.eventId === claimB.eventId);
    expect(finalEntry).toBeDefined();
    expect(finalEntry?.winningEventId).toBe("compete-e3");
    expect(finalEntry?.winningVolunteerId).toBe("v-compete-b");
    expect(finalEntry?.decision).toEqual(expect.stringContaining("v-compete-b"));
    expect(finalEntry?.decidingFactor).toBe("temporal_proximity");
    expect(finalEntry?.resolution).toEqual(expect.stringContaining("temporal proximity"));
    expect(finalEntry?.timestamp).toBeInstanceOf(Date);

    // Evidence must identify every claim event considered (founding event excluded: it has no volunteerId).
    const evidenceEventIds = finalEntry?.evidence.map((e) => e.eventId).sort();
    expect(evidenceEventIds).toEqual(["compete-e2", "compete-e3"]);
  });

  it.each([
    ["05-temporal-proximity-tie", "source_reliability", "v-proxtie-b"],
    ["06-source-reliability-tie", "event_timestamp", "v-srctie-b"],
    ["07-timestamp-tie", "event_id", "v-tstie-b"],
  ] as const)(
    "records the correct deciding factor for fixture %s",
    async (fixtureName, expectedFactor, expectedWinnerVolunteer) => {
      const events = loadFixture(fixtureName);
      let last;
      for (const event of events) {
        last = await request(app).post("/events").send(event).expect(201);
      }

      const donationId = events[0].donationId;
      const lastAudit = await AuditLogModel.findOne({ donationId }).sort({ timestamp: -1 });

      expect(lastAudit?.decidingFactor).toBe(expectedFactor);
      expect(lastAudit?.winningVolunteerId).toBe(expectedWinnerVolunteer);
      expect(last?.status).toBe(201);
    }
  );
});
