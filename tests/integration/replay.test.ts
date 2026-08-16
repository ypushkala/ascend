import request from "supertest";
import type { Express } from "express";
import { createApp } from "../../src/app";
import { EventModel } from "../../src/models/Event";
import { DonationStateModel } from "../../src/models/DonationState";
import { VolunteerStateModel } from "../../src/models/VolunteerState";
import { AuditLogModel } from "../../src/models/AuditLog";
import { connectTestDb, disconnectTestDb } from "../helpers/testDb";
import { loadFixture, type RawEventPayload } from "../helpers/fixtures";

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

async function postAll(events: RawEventPayload[]) {
  for (const event of events) {
    const response = await request(app).post("/events").send(event);
    expect(response.status).toBe(201);
  }
}

async function stateCollectionCounts() {
  const [donations, volunteers, auditEntries] = await Promise.all([
    DonationStateModel.countDocuments({}),
    VolunteerStateModel.countDocuments({}),
    AuditLogModel.countDocuments({}),
  ]);
  return { donations, volunteers, auditEntries };
}

describe("GET /events/replay", () => {
  it("performs a complete replay and reconstructs donation/volunteer state using the same engine as live ingestion", async () => {
    await postAll(loadFixture("08-replay-reproducing-same-state"));

    const response = await request(app).get("/events/replay");
    expect(response.status).toBe(200);

    const donationA = response.body.donations.find((d: { donationId: string }) => d.donationId === "d-replay-a");
    const donationB = response.body.donations.find((d: { donationId: string }) => d.donationId === "d-replay-b");

    expect(donationA).toMatchObject({ status: "assigned", assignedVolunteerId: "v-replay-1" });
    expect(donationB).toMatchObject({ status: "assigned", assignedVolunteerId: "v-replay-3" });

    const volunteerIds = response.body.volunteers.map((v: { volunteerId: string }) => v.volunteerId).sort();
    expect(volunteerIds).toEqual(["v-replay-1", "v-replay-3"]);
  });

  it("restricts reconstruction to the requested time range", async () => {
    await postAll(loadFixture("08-replay-reproducing-same-state"));

    const response = await request(app)
      .get("/events/replay")
      .query({ to: "2026-08-16T09:05:00.000Z" });

    expect(response.status).toBe(200);

    const donationA = response.body.donations.find((d: { donationId: string }) => d.donationId === "d-replay-a");
    const donationB = response.body.donations.find((d: { donationId: string }) => d.donationId === "d-replay-b");

    expect(donationA).toMatchObject({ status: "assigned", assignedVolunteerId: "v-replay-1" });
    expect(donationB).toMatchObject({ status: "unclaimed", assignedVolunteerId: null });

    const volunteerIds = response.body.volunteers.map((v: { volunteerId: string }) => v.volunteerId);
    expect(volunteerIds).toEqual(["v-replay-1"]);
  });

  it("reconstructs the correct winner from out-of-order events regardless of arrival order", async () => {
    await postAll(loadFixture("04-out-of-order-events"));

    const response = await request(app).get("/events/replay");
    const donation = response.body.donations.find(
      (d: { donationId: string }) => d.donationId === "d-outoforder-1"
    );

    expect(donation).toMatchObject({ assignedVolunteerId: "v-ooo-1", assignedEventId: "ooo-e2" });
  });

  it("produces identical results on repeated replay of the same range", async () => {
    await postAll(loadFixture("08-replay-reproducing-same-state"));

    const first = await request(app).get("/events/replay");
    const second = await request(app).get("/events/replay");

    expect(first.body).toEqual(second.body);
  });

  it("matches live donation state (live/replay consistency)", async () => {
    await postAll(loadFixture("08-replay-reproducing-same-state"));

    const replay = await request(app).get("/events/replay");
    const liveDonations = await DonationStateModel.find({}).lean();

    for (const live of liveDonations) {
      const replayed = replay.body.donations.find(
        (d: { donationId: string }) => d.donationId === live.donationId
      );
      expect(replayed).toMatchObject({
        status: live.status,
        assignedVolunteerId: live.assignedVolunteerId,
        assignedEventId: live.assignedEventId,
      });
    }
  });

  it("does not mutate live/current state (DonationState, VolunteerState, AuditLog are untouched)", async () => {
    await postAll(loadFixture("08-replay-reproducing-same-state"));

    const before = await stateCollectionCounts();

    await request(app).get("/events/replay");
    await request(app).get("/events/replay").query({ to: "2026-08-16T09:05:00.000Z" });
    await request(app).get("/events/replay").query({ from: "2026-08-16T09:00:00.000Z" });

    const after = await stateCollectionCounts();
    expect(after).toEqual(before);
  });

  it("returns 400 for a malformed from/to query", async () => {
    const response = await request(app).get("/events/replay").query({ from: "not-a-date" });
    expect(response.status).toBe(400);
  });

  it("returns 400 when from is after to", async () => {
    const response = await request(app)
      .get("/events/replay")
      .query({ from: "2026-08-16T10:00:00.000Z", to: "2026-08-16T09:00:00.000Z" });
    expect(response.status).toBe(400);
  });
});
