export type EventSource = "mobile" | "web" | "partner";

export type DecidingFactor =
  | "temporal_proximity"
  | "source_reliability"
  | "event_timestamp"
  | "event_id"
  | "none";

export interface Location {
  lat: number;
  lng: number;
}

export interface Donation {
  donationId: string;
  status: "unclaimed" | "assigned";
  assignedVolunteerId: string | null;
  assignedEventId: string | null;
  expectedPickupTime: string | null;
  location: Location | null;
  decidingFactor: DecidingFactor;
  lastDecisionAt: string;
}

export interface Volunteer {
  volunteerId: string;
  status: "available" | "assigned";
  assignedDonationIds: string[];
}

export interface EvidenceEvent {
  eventId: string;
  volunteerId: string | null;
  source: EventSource;
  pickupTime: string;
  timestamp: string;
}

export interface AuditLogEntry {
  eventId: string;
  donationId: string;
  decision: string;
  decidingFactor: DecidingFactor;
  resolution: string;
  winningEventId: string | null;
  winningVolunteerId: string | null;
  evidence: EvidenceEvent[];
  timestamp: string;
}

/** A donation as reconstructed by the replay endpoint (subset of live Donation fields). */
export interface DonationSnapshot {
  donationId: string;
  status: "unclaimed" | "assigned";
  assignedVolunteerId: string | null;
  assignedEventId: string | null;
  expectedPickupTime: string | null;
  location: Location | null;
  decidingFactor: DecidingFactor;
}

export interface VolunteerSnapshot {
  volunteerId: string;
  assignedDonationIds: string[];
}

export interface ReplayState {
  donations: DonationSnapshot[];
  volunteers: VolunteerSnapshot[];
}

export interface HealthStatus {
  status: string;
}
