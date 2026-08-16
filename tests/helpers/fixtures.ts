import fs from "fs";
import path from "path";

const FIXTURES_DIR = path.resolve(__dirname, "../../fixtures/scenarios");

export interface RawEventPayload {
  eventId: string;
  donationId: string;
  volunteerId?: string;
  pickupTime: string;
  location: { lat: number; lng: number };
  source: "mobile" | "web" | "partner";
  timestamp: string;
}

export type FixtureName =
  | "01-basic-assignment"
  | "02-duplicate-event"
  | "03-two-volunteers-competing"
  | "04-out-of-order-events"
  | "05-temporal-proximity-tie"
  | "06-source-reliability-tie"
  | "07-timestamp-tie"
  | "08-replay-reproducing-same-state";

/** Loads a reusable event-stream fixture (over-the-wire JSON shape, as sent to POST /events). */
export function loadFixture(name: FixtureName): RawEventPayload[] {
  const filePath = path.join(FIXTURES_DIR, `${name}.json`);
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as RawEventPayload[];
}
