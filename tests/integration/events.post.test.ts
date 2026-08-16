import request from "supertest";
import type { Express } from "express";
import { createApp } from "../../src/app";
import { EventModel } from "../../src/models/Event";
import { DonationStateModel } from "../../src/models/DonationState";
import { VolunteerStateModel } from "../../src/models/VolunteerState";
import { AuditLogModel } from "../../src/models/AuditLog";
import { connectTestDb, disconnectTestDb } from "../helpers/testDb";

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

function validEventPayload(overrides: Record<string, unknown> = {}) {
  return {
    eventId: "evt-1",
    donationId: "don-1",
    volunteerId: "vol-1",
    pickupTime: "2026-08-16T12:00:00.000Z",
    location: { lat: 37.7749, lng: -122.4194 },
    source: "mobile",
    timestamp: "2026-08-16T11:00:00.000Z",
    ...overrides,
  };
}

describe("POST /events", () => {
  it("returns 201 and persists a valid event", async () => {
    const payload = validEventPayload();

    const response = await request(app).post("/events").send(payload);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      eventId: payload.eventId,
      donationId: payload.donationId,
      volunteerId: payload.volunteerId,
      source: payload.source,
    });

    const stored = await EventModel.findOne({ eventId: payload.eventId });
    expect(stored).not.toBeNull();
  });

  it("returns 201 for a valid event without volunteerId (optional field)", async () => {
    const payload = validEventPayload({ eventId: "evt-no-vol", volunteerId: undefined });
    delete (payload as Record<string, unknown>).volunteerId;

    const response = await request(app).post("/events").send(payload);

    expect(response.status).toBe(201);
    expect(response.body.volunteerId).toBeUndefined();
  });

  it.each([
    ["missing eventId", { eventId: undefined }],
    ["missing donationId", { donationId: undefined }],
    ["missing pickupTime", { pickupTime: undefined }],
    ["invalid pickupTime", { pickupTime: "not-a-date" }],
    ["missing location", { location: undefined }],
    ["missing location.lat", { location: { lng: -122.4 } }],
    ["non-numeric location.lat", { location: { lat: "north", lng: -122.4 } }],
    ["invalid source", { source: "carrier-pigeon" }],
    ["missing source", { source: undefined }],
    ["missing timestamp", { timestamp: undefined }],
    ["invalid timestamp", { timestamp: "not-a-date" }],
  ])("returns 400 for malformed event: %s", async (_label, overrides) => {
    const payload = validEventPayload(overrides as Record<string, unknown>);
    for (const [key, value] of Object.entries(overrides as Record<string, unknown>)) {
      if (value === undefined) delete (payload as Record<string, unknown>)[key];
    }

    const response = await request(app).post("/events").send(payload);

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Malformed event");
    expect(Array.isArray(response.body.details)).toBe(true);
    expect(response.body.details.length).toBeGreaterThan(0);
  });

  it("returns 400 for a non-object body", async () => {
    const response = await request(app)
      .post("/events")
      .set("Content-Type", "application/json")
      .send(JSON.stringify(["not", "an", "object"]));

    expect(response.status).toBe(400);
  });

  it("returns 400 for malformed JSON in the request body", async () => {
    const response = await request(app)
      .post("/events")
      .set("Content-Type", "application/json")
      .send("{not valid json");

    expect(response.status).toBe(400);
  });

  it("returns 409 when the same eventId is submitted twice", async () => {
    const payload = validEventPayload({ eventId: "evt-dup" });

    const first = await request(app).post("/events").send(payload);
    expect(first.status).toBe(201);

    const second = await request(app).post("/events").send(payload);
    expect(second.status).toBe(409);
    expect(second.body.error).toBe("Duplicate event");

    const count = await EventModel.countDocuments({ eventId: "evt-dup" });
    expect(count).toBe(1);
  });

  it("returns 409 for the same eventId even when the rest of the payload differs, and does not alter the stored event", async () => {
    const original = validEventPayload({ eventId: "evt-changed", volunteerId: "vol-original" });
    const first = await request(app).post("/events").send(original);
    expect(first.status).toBe(201);

    const changed = validEventPayload({
      eventId: "evt-changed",
      volunteerId: "vol-different",
      pickupTime: "2026-08-16T18:00:00.000Z",
      source: "partner",
    });
    const second = await request(app).post("/events").send(changed);

    expect(second.status).toBe(409);

    const stored = await EventModel.findOne({ eventId: "evt-changed" });
    expect(stored?.volunteerId).toBe("vol-original");
    expect(stored?.source).toBe("mobile");
    const count = await EventModel.countDocuments({ eventId: "evt-changed" });
    expect(count).toBe(1);
  });

  it("allows two different eventIds for the same donationId (not duplicates)", async () => {
    const first = await request(app)
      .post("/events")
      .send(validEventPayload({ eventId: "evt-a", donationId: "don-shared" }));
    const second = await request(app)
      .post("/events")
      .send(validEventPayload({ eventId: "evt-b", donationId: "don-shared", volunteerId: "vol-2" }));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const count = await EventModel.countDocuments({ donationId: "don-shared" });
    expect(count).toBe(2);
  });

  it("enforces eventId uniqueness at the database level under concurrent submissions", async () => {
    const payload = validEventPayload({ eventId: "evt-race" });

    const results = await Promise.all([
      request(app).post("/events").send(payload),
      request(app).post("/events").send(payload),
      request(app).post("/events").send(payload),
    ]);

    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409]);

    const count = await EventModel.countDocuments({ eventId: "evt-race" });
    expect(count).toBe(1);
  });
});
