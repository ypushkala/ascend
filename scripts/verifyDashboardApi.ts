/* eslint-disable no-console */
import http from "http";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { createApp } from "../src/app";

async function main(): Promise<void> {
  // A replica set (even single-node) is required: event processing writes
  // DonationState/VolunteerState/AuditLog inside a MongoDB transaction.
  const mongoReplSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongoReplSet.getUri());
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  const events = [
    {
      eventId: "verify-e1",
      donationId: "verify-d1",
      pickupTime: "2026-08-16T12:00:00.000Z",
      location: { lat: 37.7749, lng: -122.4194 },
      source: "web",
      timestamp: "2026-08-16T09:00:00.000Z",
    },
    {
      eventId: "verify-e2",
      donationId: "verify-d1",
      volunteerId: "verify-v1",
      pickupTime: "2026-08-16T12:10:00.000Z",
      location: { lat: 37.7749, lng: -122.4194 },
      source: "mobile",
      timestamp: "2026-08-16T09:10:00.000Z",
    },
    {
      eventId: "verify-e3",
      donationId: "verify-d1",
      volunteerId: "verify-v2",
      pickupTime: "2026-08-16T12:02:00.000Z",
      location: { lat: 37.7749, lng: -122.4194 },
      source: "web",
      timestamp: "2026-08-16T09:12:00.000Z",
    },
  ];

  for (const event of events) {
    const res = await fetch(`${baseUrl}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
    console.log(`POST /events ${event.eventId} -> ${res.status}`);
  }

  const endpoints = [
    "/donations",
    "/volunteers",
    "/audit-logs",
    "/audit-logs?donationId=verify-d1",
    "/events/replay",
    "/events/replay?to=2026-08-16T09:10:00.000Z",
  ];

  for (const path of endpoints) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { Origin: "http://localhost:5173" },
    });
    const body = await res.json();
    console.log(`\nGET ${path} -> ${res.status}`);
    console.log(`Access-Control-Allow-Origin: ${res.headers.get("access-control-allow-origin")}`);
    console.log(JSON.stringify(body, null, 2));
  }

  await new Promise<void>((resolve) => server.close(() => resolve()));
  await mongoose.disconnect();
  await mongoReplSet.stop();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
