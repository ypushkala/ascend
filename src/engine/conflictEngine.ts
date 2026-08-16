import {
  ConflictResolutionInput,
  ConflictResolutionResult,
  DecidingFactor,
  DonationClaimEvent,
  DonationStateSnapshot,
  ReconstructedState,
  SOURCE_RELIABILITY_ORDER,
  VolunteerStateSnapshot,
} from "./types";

function sourceRank(source: DonationClaimEvent["source"]): number {
  const rank = SOURCE_RELIABILITY_ORDER.indexOf(source);
  return rank === -1 ? SOURCE_RELIABILITY_ORDER.length : rank;
}

function temporalProximityMs(event: DonationClaimEvent, expectedPickupTime: Date): number {
  return Math.abs(event.pickupTime.getTime() - expectedPickupTime.getTime());
}

/**
 * Deterministic comparator: negative when `a` should be preferred over `b`.
 * Criteria are applied strictly in priority order, so the result never
 * depends on input array order or the order events were processed in.
 */
function compareClaims(a: DonationClaimEvent, b: DonationClaimEvent, expectedPickupTime: Date): number {
  const proximityDiff = temporalProximityMs(a, expectedPickupTime) - temporalProximityMs(b, expectedPickupTime);
  if (proximityDiff !== 0) return proximityDiff;

  const sourceDiff = sourceRank(a.source) - sourceRank(b.source);
  if (sourceDiff !== 0) return sourceDiff;

  const timestampDiff = a.timestamp.getTime() - b.timestamp.getTime();
  if (timestampDiff !== 0) return timestampDiff;

  if (a.eventId < b.eventId) return -1;
  if (a.eventId > b.eventId) return 1;
  return 0;
}

function decidingFactorBetween(
  a: DonationClaimEvent,
  b: DonationClaimEvent,
  expectedPickupTime: Date
): DecidingFactor {
  if (temporalProximityMs(a, expectedPickupTime) !== temporalProximityMs(b, expectedPickupTime)) {
    return "temporal_proximity";
  }
  if (sourceRank(a.source) !== sourceRank(b.source)) return "source_reliability";
  if (a.timestamp.getTime() !== b.timestamp.getTime()) return "event_timestamp";
  if (a.eventId !== b.eventId) return "event_id";
  return "none";
}

function describeResolution(factor: DecidingFactor, candidateCount: number): string {
  if (candidateCount === 1) {
    return "Only one volunteer claim was available for this donation; assigned without contention.";
  }
  switch (factor) {
    case "temporal_proximity":
      return "Resolved by temporal proximity: the winning claim's pickup time was closest to the donation's expected pickup time.";
    case "source_reliability":
      return "Resolved by source reliability: mobile takes precedence over web, and web takes precedence over partner.";
    case "event_timestamp":
      return "Resolved by event timestamp: the earliest recorded claim was preferred.";
    case "event_id":
      return "Resolved by eventId as the final deterministic tie-breaker; all preceding criteria were fully tied.";
    case "none":
    default:
      return "No contention to resolve.";
  }
}

/**
 * Determines which volunteer, if any, is assigned to a donation, given the
 * full set of events known for that donation.
 *
 * Pure function: same input always produces the same output. Callers are
 * responsible for supplying the complete, deduplicated event set for the
 * donation (both live and replay processors must use this same function so
 * that decisions never diverge between the two).
 */
export function resolveDonationConflict(input: ConflictResolutionInput): ConflictResolutionResult {
  const { donationId, expectedPickupTime, events } = input;

  const candidates = events.filter(
    (event) =>
      event.donationId === donationId &&
      typeof event.volunteerId === "string" &&
      event.volunteerId.trim().length > 0
  );

  if (candidates.length === 0) {
    return {
      donationId,
      winningEventId: null,
      winningVolunteerId: null,
      decision: `No volunteer has claimed donation ${donationId} yet.`,
      decidingFactor: "none",
      resolution: "No claim events were available for evaluation.",
      evidence: [],
    };
  }

  const sorted = [...candidates].sort((a, b) => compareClaims(a, b, expectedPickupTime));
  const winner = sorted[0];
  const runnerUp = sorted[1];

  const decidingFactor: DecidingFactor = runnerUp
    ? decidingFactorBetween(winner, runnerUp, expectedPickupTime)
    : "none";

  return {
    donationId,
    winningEventId: winner.eventId,
    winningVolunteerId: winner.volunteerId ?? null,
    decision: `Volunteer ${winner.volunteerId} (event ${winner.eventId}) is assigned to donation ${donationId}.`,
    decidingFactor,
    resolution: describeResolution(decidingFactor, sorted.length),
    evidence: sorted,
  };
}

/**
 * Identifies the event that establishes a donation's expected pickup time.
 *
 * Defined as the chronologically first event for the donation, ordered by
 * `timestamp` (not array/arrival order) and tie-broken by `eventId`, so it is
 * fully deterministic and independent of processing or replay order. This is
 * intentionally the same event whether the donation's founding post carries a
 * volunteerId or not.
 */
export function findFoundingEvent(events: DonationClaimEvent[]): DonationClaimEvent | null {
  if (events.length === 0) return null;

  return events.reduce((earliest, candidate) => {
    const timeDiff = candidate.timestamp.getTime() - earliest.timestamp.getTime();
    if (timeDiff < 0) return candidate;
    if (timeDiff > 0) return earliest;
    return candidate.eventId < earliest.eventId ? candidate : earliest;
  });
}

/** Derives a donation's expected pickup time from its own event history. Pure and order-independent. */
export function deriveExpectedPickupTime(events: DonationClaimEvent[]): Date | null {
  return findFoundingEvent(events)?.pickupTime ?? null;
}

/**
 * Resolves a donation's current assignment directly from its raw event
 * history, deriving the expected pickup time internally. This is the single
 * entry point both the live event processor and the replay processor should
 * call — it composes `deriveExpectedPickupTime` and `resolveDonationConflict`
 * so there is exactly one conflict-resolution algorithm in the system.
 */
export function resolveDonationFromHistory(
  donationId: string,
  events: DonationClaimEvent[]
): ConflictResolutionResult {
  const donationEvents = events.filter((event) => event.donationId === donationId);
  const expectedPickupTime = deriveExpectedPickupTime(donationEvents);

  if (!expectedPickupTime) {
    return {
      donationId,
      winningEventId: null,
      winningVolunteerId: null,
      decision: `No events have been recorded for donation ${donationId} yet.`,
      decidingFactor: "none",
      resolution: "No events were available for evaluation.",
      evidence: [],
    };
  }

  return resolveDonationConflict({ donationId, expectedPickupTime, events: donationEvents });
}

/**
 * Reconstructs the full donation/volunteer state from an arbitrary set of
 * events (live history or a replayed subset). Grouping and ordering are
 * derived entirely from event data, never from array order, so the same
 * event set always reconstructs to the same state — whether called live or
 * during replay.
 */
export function reconstructState(events: DonationClaimEvent[]): ReconstructedState {
  const donationIds = Array.from(new Set(events.map((event) => event.donationId))).sort();

  const donations: DonationStateSnapshot[] = donationIds.map((donationId) => {
    const donationEvents = events.filter((event) => event.donationId === donationId);
    const founding = findFoundingEvent(donationEvents);
    const decision = resolveDonationFromHistory(donationId, donationEvents);

    return {
      donationId,
      status: decision.winningVolunteerId ? "assigned" : "unclaimed",
      assignedVolunteerId: decision.winningVolunteerId,
      assignedEventId: decision.winningEventId,
      expectedPickupTime: founding?.pickupTime ?? null,
      location: founding?.location ?? null,
      decidingFactor: decision.decidingFactor,
    };
  });

  const volunteerAssignments = new Map<string, Set<string>>();
  for (const donation of donations) {
    if (!donation.assignedVolunteerId) continue;
    if (!volunteerAssignments.has(donation.assignedVolunteerId)) {
      volunteerAssignments.set(donation.assignedVolunteerId, new Set());
    }
    volunteerAssignments.get(donation.assignedVolunteerId)!.add(donation.donationId);
  }

  const volunteers: VolunteerStateSnapshot[] = Array.from(volunteerAssignments.entries())
    .map(([volunteerId, donationIdSet]) => ({
      volunteerId,
      assignedDonationIds: Array.from(donationIdSet).sort(),
    }))
    .sort((a, b) => (a.volunteerId < b.volunteerId ? -1 : a.volunteerId > b.volunteerId ? 1 : 0));

  return { donations, volunteers };
}
