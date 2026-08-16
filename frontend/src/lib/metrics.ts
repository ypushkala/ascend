import type { AuditLogEntry, Donation, EventSource, EvidenceEvent } from "../api/types";

/**
 * Presentational-only derivations from already-fetched API responses.
 * Nothing here makes or re-makes a decision — it only counts, filters, and
 * looks up data the backend already computed and returned. The backend
 * remains the single source of truth for every assignment/conflict outcome.
 */

/** A donation's `decidingFactor` is "none" only when a single claim won without contention. */
export function isContested(donation: Pick<Donation, "decidingFactor">): boolean {
  return donation.decidingFactor !== "none";
}

export function countAssignedVolunteers(volunteers: { status: string }[]): number {
  return volunteers.filter((v) => v.status === "assigned").length;
}

export function countOpenConflicts(donations: Pick<Donation, "decidingFactor">[]): number {
  return donations.filter(isContested).length;
}

/**
 * The audit-log collection has exactly one entry per successfully processed
 * event, so its length is a real (not fabricated) processed-event count —
 * but the API caps how many entries a single request returns. When the
 * fetched page is exactly at that cap, the true total may be higher, so
 * callers should treat the count as a floor, not an exact total.
 */
export function isPossiblyTruncated(entries: unknown[], fetchLimit: number): boolean {
  return entries.length >= fetchLimit;
}

/** Events per second over a trailing window, computed from real audit timestamps. Null when there's nothing to measure. */
export function deriveEventsPerSecond(
  entries: Pick<AuditLogEntry, "timestamp">[],
  windowSeconds = 60,
  now: number = Date.now()
): number | null {
  if (entries.length === 0) return null;
  const windowStart = now - windowSeconds * 1000;
  const inWindow = entries.filter((e) => new Date(e.timestamp).getTime() >= windowStart).length;
  if (inWindow === 0) return 0;
  return inWindow / windowSeconds;
}

/**
 * Maps eventId -> the evidence record for that event, built from every audit
 * entry's evidence list. Only claim events (with a volunteerId) ever appear
 * in evidence, so non-claim (e.g. donation-posting) events are not found
 * here — that's a real gap in what the API exposes, not a bug in this map.
 */
export function buildEvidenceIndex(entries: Pick<AuditLogEntry, "evidence">[]): Map<string, EvidenceEvent> {
  const index = new Map<string, EvidenceEvent>();
  for (const entry of entries) {
    for (const evidence of entry.evidence) {
      if (!index.has(evidence.eventId)) {
        index.set(evidence.eventId, evidence);
      }
    }
  }
  return index;
}

/** The source of the event that currently holds a donation's assignment, if derivable from loaded audit evidence. */
export function deriveDonationSource(
  donation: Pick<Donation, "assignedEventId">,
  evidenceIndex: Map<string, EvidenceEvent>
): EventSource | null {
  if (!donation.assignedEventId) return null;
  return evidenceIndex.get(donation.assignedEventId)?.source ?? null;
}

export type DonationStatusLabel = "Awaiting volunteer" | "Assigned" | "Reconciled";

/**
 * Display-only status label. This backend always resolves a conflict in the
 * same request that detects it (there is no persisted "still open" state),
 * so a donation is never genuinely mid-conflict when read back — "Reconciled"
 * marks a donation whose current winner beat at least one other claim.
 */
export function donationStatusLabel(donation: Pick<Donation, "status" | "decidingFactor">): DonationStatusLabel {
  if (donation.status === "unclaimed") return "Awaiting volunteer";
  return isContested(donation) ? "Reconciled" : "Assigned";
}
