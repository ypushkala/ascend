/* eslint-disable no-console */
import http from "http";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { createApp } from "../src/app";

interface EventPayload {
  eventId: string;
  donationId: string;
  volunteerId?: string;
  pickupTime: string;
  location: { lat: number; lng: number };
  source: "mobile" | "web" | "partner";
  timestamp: string;
}

const BASE_TIME = Date.parse("2026-08-16T09:00:00.000Z");
const SOURCES: EventPayload["source"][] = ["mobile", "web", "partner"];

function iso(offsetMs: number): string {
  return new Date(BASE_TIME + offsetMs).toISOString();
}

async function startServer(): Promise<{ baseUrl: string; stop: () => Promise<void> }> {
  // A replica set (even single-node) is required: event processing writes
  // DonationState/VolunteerState/AuditLog inside a MongoDB transaction.
  const mongoReplSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongoReplSet.getUri());
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    stop: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await mongoose.disconnect();
      await mongoReplSet.stop();
    },
  };
}

async function postEvent(baseUrl: string, payload: EventPayload): Promise<number> {
  const res = await fetch(`${baseUrl}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.status;
}

async function postConcurrent(
  baseUrl: string,
  payloads: EventPayload[],
  concurrency: number
): Promise<number[]> {
  const statuses: number[] = new Array(payloads.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < payloads.length) {
      const current = nextIndex++;
      statuses[current] = await postEvent(baseUrl, payloads[current]);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return statuses;
}

interface ScenarioResult {
  name: string;
  count: number;
  seconds: number;
  throughput: number;
  statusCounts: Record<number, number>;
}

async function runScenario(
  name: string,
  baseUrl: string,
  payloads: EventPayload[],
  concurrency: number
): Promise<ScenarioResult> {
  const start = process.hrtime.bigint();
  const statuses = await postConcurrent(baseUrl, payloads, concurrency);
  const end = process.hrtime.bigint();
  const seconds = Number(end - start) / 1e9;
  const throughput = payloads.length / seconds;

  const statusCounts: Record<number, number> = {};
  for (const status of statuses) {
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  }

  const result: ScenarioResult = { name, count: payloads.length, seconds, throughput, statusCounts };
  console.log(
    `${name.padEnd(28)} n=${String(payloads.length).padEnd(6)} concurrency=${String(concurrency).padEnd(
      3
    )} time=${seconds.toFixed(3)}s throughput=${throughput.toFixed(1)} req/s statuses=${JSON.stringify(
      statusCounts
    )}`
  );
  return result;
}

function baselinePayloads(count: number, prefix: string): EventPayload[] {
  return Array.from({ length: count }, (_, i) => ({
    eventId: `${prefix}-e${i}`,
    donationId: `${prefix}-d${i}`,
    volunteerId: `${prefix}-v${i}`,
    pickupTime: iso(i * 1000),
    location: { lat: 37.7749, lng: -122.4194 },
    source: SOURCES[i % SOURCES.length],
    timestamp: iso(i * 1000),
  }));
}

function conflictHeavyPayloads(donationCount: number, claimsPerDonation: number, prefix: string): EventPayload[] {
  const payloads: EventPayload[] = [];
  for (let d = 0; d < donationCount; d++) {
    for (let c = 0; c < claimsPerDonation; c++) {
      payloads.push({
        eventId: `${prefix}-d${d}-e${c}`,
        donationId: `${prefix}-d${d}`,
        volunteerId: `${prefix}-d${d}-v${c}`,
        pickupTime: iso(c * 60_000),
        location: { lat: 37.7749, lng: -122.4194 },
        source: SOURCES[c % SOURCES.length],
        timestamp: iso(c * 1000),
      });
    }
  }
  return payloads;
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function main(): Promise<void> {
  const { baseUrl, stop } = await startServer();
  console.log(`Benchmark server up at ${baseUrl}\n`);

  const results: ScenarioResult[] = [];

  // 1. Baseline throughput: unique donations/volunteers, serial (concurrency=1) — worst-case per-event latency.
  results.push(await runScenario("baseline-serial", baseUrl, baselinePayloads(200, "bl-serial"), 1));

  // 2. Baseline throughput under moderate concurrency, matching typical multi-client ingestion.
  results.push(await runScenario("baseline-concurrent", baseUrl, baselinePayloads(1000, "bl-conc"), 20));

  // 3. Duplicate-heavy: seed events, then flood resubmissions of the same eventIds (expect 409s).
  const seeds = baselinePayloads(100, "dup-seed");
  await postConcurrent(baseUrl, seeds, 20); // untimed setup
  const duplicateResubmissions = shuffle(
    Array.from({ length: 4 }, () => seeds).flat().map((p) => ({ ...p }))
  );
  results.push(await runScenario("duplicate-heavy", baseUrl, duplicateResubmissions, 20));

  // 4. Conflict-heavy: many competing claims against a small set of donations, forcing a full
  //    history re-fetch + re-resolution on every single event.
  results.push(
    await runScenario("conflict-heavy", baseUrl, conflictHeavyPayloads(20, 50, "conf"), 20)
  );

  // 5. Out-of-order: same shape as baseline but submission order is shuffled relative to timestamp.
  results.push(
    await runScenario("out-of-order", baseUrl, shuffle(baselinePayloads(1000, "ooo")), 20)
  );

  await stop();

  console.log("\nSummary (target: ~100 events/sec):");
  for (const r of results) {
    const verdict = r.throughput >= 100 ? "OK" : "BELOW TARGET";
    console.log(`  ${r.name.padEnd(24)} ${r.throughput.toFixed(1).padStart(8)} req/s  [${verdict}]`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
