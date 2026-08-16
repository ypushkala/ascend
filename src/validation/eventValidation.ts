import { EVENT_SOURCES, type EventSource } from "../engine/types";

export interface ValidatedEventInput {
  eventId: string;
  donationId: string;
  volunteerId?: string;
  pickupTime: Date;
  location: { lat: number; lng: number };
  source: EventSource;
  timestamp: Date;
}

export type EventValidationResult =
  | { valid: true; data: ValidatedEventInput }
  | { valid: false; errors: string[] };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== "string" || value.trim().length === 0) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/**
 * Validates and normalizes a raw request body into a well-typed event.
 * Pure function: no I/O, no side effects.
 */
export function validateEventInput(body: unknown): EventValidationResult {
  const errors: string[] = [];

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { valid: false, errors: ["Request body must be a JSON object"] };
  }

  const b = body as Record<string, unknown>;

  if (!isNonEmptyString(b.eventId)) {
    errors.push("eventId is required and must be a non-empty string");
  }

  if (!isNonEmptyString(b.donationId)) {
    errors.push("donationId is required and must be a non-empty string");
  }

  if (b.volunteerId !== undefined && !isNonEmptyString(b.volunteerId)) {
    errors.push("volunteerId, when provided, must be a non-empty string");
  }

  const pickupTime = parseIsoDate(b.pickupTime);
  if (!pickupTime) {
    errors.push("pickupTime is required and must be a valid ISO timestamp");
  }

  if (
    typeof b.location !== "object" ||
    b.location === null ||
    Array.isArray(b.location)
  ) {
    errors.push("location is required and must be an object with lat and lng");
  } else {
    const loc = b.location as Record<string, unknown>;
    if (!isFiniteNumber(loc.lat)) {
      errors.push("location.lat is required and must be a finite number");
    }
    if (!isFiniteNumber(loc.lng)) {
      errors.push("location.lng is required and must be a finite number");
    }
  }

  if (typeof b.source !== "string" || !EVENT_SOURCES.includes(b.source as EventSource)) {
    errors.push(`source is required and must be one of: ${EVENT_SOURCES.join(", ")}`);
  }

  const timestamp = parseIsoDate(b.timestamp);
  if (!timestamp) {
    errors.push("timestamp is required and must be a valid ISO timestamp");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const location = b.location as Record<string, unknown>;

  return {
    valid: true,
    data: {
      eventId: (b.eventId as string).trim(),
      donationId: (b.donationId as string).trim(),
      volunteerId: isNonEmptyString(b.volunteerId) ? b.volunteerId.trim() : undefined,
      pickupTime: pickupTime as Date,
      location: { lat: location.lat as number, lng: location.lng as number },
      source: b.source as EventSource,
      timestamp: timestamp as Date,
    },
  };
}
