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

describe("GET /donations", () => {
  it("lists current donation state", async () => {
    await postAll(loadFixture("03-two-volunteers-competing"));

    const response = await request(app).get("/donations");

    expect(response.status).toBe(200);
    expect(response.body.donations).toHaveLength(1);
    expect(response.body.donations[0]).toMatchObject({
      donationId: "d-compete-1",
      status: "assigned",
      assignedVolunteerId: "v-compete-b",
    });
  });

  it("returns an empty list when nothing has been ingested", async () => {
    const response = await request(app).get("/donations");
    expect(response.status).toBe(200);
    expect(response.body.donations).toEqual([]);
  });
});

describe("GET /volunteers", () => {
  it("lists current volunteer assignment state, including losing claimants as available", async () => {
    await postAll(loadFixture("03-two-volunteers-competing"));

    const response = await request(app).get("/volunteers");

    expect(response.status).toBe(200);
    const byId = Object.fromEntries(
      response.body.volunteers.map((v: { volunteerId: string }) => [v.volunteerId, v])
    );
    expect(byId["v-compete-b"]).toMatchObject({ status: "assigned", assignedDonationIds: ["d-compete-1"] });
    expect(byId["v-compete-a"]).toMatchObject({ status: "available", assignedDonationIds: [] });
  });
});

describe("GET /audit-logs", () => {
  it("lists audit entries newest first and identifies evidence/resolution/decision", async () => {
    await postAll(loadFixture("03-two-volunteers-competing"));

    const response = await request(app).get("/audit-logs");

    expect(response.status).toBe(200);
    expect(response.body.auditLogs).toHaveLength(3);
    const timestamps = response.body.auditLogs.map((e: { timestamp: string }) => new Date(e.timestamp).getTime());
    expect(timestamps).toEqual([...timestamps].sort((a, b) => b - a));

    const latest = response.body.auditLogs[0];
    expect(latest.donationId).toBe("d-compete-1");
    expect(latest).toHaveProperty("decision");
    expect(latest).toHaveProperty("resolution");
    expect(Array.isArray(latest.evidence)).toBe(true);
  });

  it("filters by donationId", async () => {
    await postAll(loadFixture("01-basic-assignment"));
    await postAll(loadFixture("03-two-volunteers-competing"));

    const response = await request(app).get("/audit-logs").query({ donationId: "d-basic-1" });

    expect(response.status).toBe(200);
    expect(response.body.auditLogs.length).toBeGreaterThan(0);
    for (const entry of response.body.auditLogs) {
      expect(entry.donationId).toBe("d-basic-1");
    }
  });
});
