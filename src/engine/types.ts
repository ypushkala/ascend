/**
 * Pure types for the conflict-resolution engine.
 * This module must have zero runtime dependencies (no Express, MongoDB, HTTP, etc).
 */

export const EVENT_SOURCES = ["mobile", "web", "partner"] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

/** mobile > web > partner, expressed as ascending "best first" order. */
export const SOURCE_RELIABILITY_ORDER: readonly EventSource[] = ["mobile", "web", "partner"];

/** A normalized event relevant to a donation's assignment decision. */
export interface DonationClaimEvent {
  eventId: string;
  donationId: string;
  volunteerId?: string;
  pickupTime: Date;
  location?: { lat: number; lng: number };
  source: EventSource;
  timestamp: Date;
}

export type DecidingFactor =
  | "temporal_proximity"
  | "source_reliability"
  | "event_timestamp"
  | "event_id"
  | "none";

export interface ConflictResolutionInput {
  donationId: string;
  /** The donation's expected/target pickup time, used to measure temporal proximity of each claim. */
  expectedPickupTime: Date;
  /** All known events for this donation (claims and non-claims alike). Order does not matter. */
  events: DonationClaimEvent[];
}

export interface ConflictResolutionResult {
  donationId: string;
  winningEventId: string | null;
  winningVolunteerId: string | null;
  /** Human-readable outcome, expressed in English rather than an enum code. */
  decision: string;
  /** Which criterion ultimately separated the winner from its closest competitor. */
  decidingFactor: DecidingFactor;
  /** Human-readable explanation of the applied tie-breaking rule. */
  resolution: string;
  /** All claim events that were considered, ordered from most to least preferred. */
  evidence: DonationClaimEvent[];
}

/** Reconstructed, point-in-time view of a single donation, derived purely from its event history. */
export interface DonationStateSnapshot {
  donationId: string;
  status: "unclaimed" | "assigned";
  assignedVolunteerId: string | null;
  assignedEventId: string | null;
  expectedPickupTime: Date | null;
  location: { lat: number; lng: number } | null;
  decidingFactor: DecidingFactor;
}

/** Reconstructed, point-in-time view of a single volunteer, derived purely from donation outcomes. */
export interface VolunteerStateSnapshot {
  volunteerId: string;
  assignedDonationIds: string[];
}

export interface ReconstructedState {
  donations: DonationStateSnapshot[];
  volunteers: VolunteerStateSnapshot[];
}
