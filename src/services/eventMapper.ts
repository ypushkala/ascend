import type { DonationClaimEvent } from "../engine/types";

/** Minimal shape needed from a persisted Event document (works with both hydrated docs and .lean() results). */
export interface PersistedEventLike {
  eventId: string;
  donationId: string;
  volunteerId?: string | null;
  pickupTime: Date;
  location?: { lat: number; lng: number } | null;
  source: DonationClaimEvent["source"];
  timestamp: Date;
}

/** Converts a persisted Mongo event into the plain shape the pure conflict engine understands. */
export function toClaimEvent(doc: PersistedEventLike): DonationClaimEvent {
  return {
    eventId: doc.eventId,
    donationId: doc.donationId,
    volunteerId: doc.volunteerId ?? undefined,
    pickupTime: doc.pickupTime,
    location: doc.location ?? undefined,
    source: doc.source,
    timestamp: doc.timestamp,
  };
}
