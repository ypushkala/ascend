import mongoose from "mongoose";
import { resolveDonationFromHistory, findFoundingEvent } from "../engine/conflictEngine";
import type { AuditLogDocument } from "../models/AuditLog";
import { AuditLogModel } from "../models/AuditLog";
import { DonationStateModel } from "../models/DonationState";
import { EventModel } from "../models/Event";
import { VolunteerStateModel } from "../models/VolunteerState";
import { toClaimEvent, type PersistedEventLike } from "./eventMapper";

// Concurrent HTTP requests can call processEvent for the same donationId at
// the same time. Two events for the *same* donation must be applied one at a
// time — otherwise both could read the same pre-update history and race to
// write DonationState, which either produces a non-deterministic final state
// or (now that writes are transactional) a storm of MongoDB write-conflict
// retries on the same document. Events for *different* donations are
// unaffected and continue to run fully concurrently.
const donationLocks = new Map<string, Promise<void>>();

async function runExclusivePerDonation<T>(donationId: string, fn: () => Promise<T>): Promise<T> {
  const previous = donationLocks.get(donationId) ?? Promise.resolve();

  let releaseGate!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  const chained = previous.then(() => gate);
  donationLocks.set(donationId, chained);

  await previous;
  try {
    return await fn();
  } finally {
    releaseGate();
    if (donationLocks.get(donationId) === chained) {
      donationLocks.delete(donationId);
    }
  }
}

/**
 * Applies a newly-ingested event to live state: re-resolves the owning
 * donation from its full event history via the single conflict-resolution
 * engine, then persists donation state, volunteer state, and an audit log
 * entry for the decision. Only ever called from live ingestion — replay
 * reconstructs state in-memory without touching these collections.
 *
 * The write side (DonationState + VolunteerState + AuditLog) runs inside a
 * single MongoDB transaction, so a decision is never partially applied —
 * this requires MongoDB to be running as a replica set (even a single-node
 * one), since standalone MongoDB does not support multi-document
 * transactions. Processing for a single donation is additionally serialized
 * in-process (see runExclusivePerDonation) so concurrent claims on the same
 * donation are applied one at a time, deterministically, instead of racing.
 */
export async function processEvent(triggeringEvent: PersistedEventLike): Promise<AuditLogDocument> {
  const donationId = triggeringEvent.donationId;

  return runExclusivePerDonation(donationId, async () => {
    const historyDocs = await EventModel.find({ donationId }).lean();
    const history = historyDocs.map(toClaimEvent);
    const decision = resolveDonationFromHistory(donationId, history);
    const founding = findFoundingEvent(history);
    const decisionTime = new Date();

    const session = await mongoose.startSession();
    let auditEntry: AuditLogDocument | undefined;

    try {
      await session.withTransaction(async () => {
        // Only this donation's previous and new assignee can possibly need a
        // VolunteerState update — every other historical claimant's state is
        // unaffected by this donation's outcome and was already correct.
        const previousDonationState = await DonationStateModel.findOne({ donationId }).session(session).lean();
        const previousWinnerId = previousDonationState?.assignedVolunteerId ?? null;

        await DonationStateModel.findOneAndUpdate(
          { donationId },
          {
            donationId,
            status: decision.winningVolunteerId ? "assigned" : "unclaimed",
            assignedVolunteerId: decision.winningVolunteerId,
            assignedEventId: decision.winningEventId,
            expectedPickupTime: founding?.pickupTime ?? null,
            location: founding?.location ?? null,
            decidingFactor: decision.decidingFactor,
            lastDecisionAt: decisionTime,
          },
          { upsert: true, new: true, session }
        );

        const affectedVolunteerIds = new Set<string>();
        if (previousWinnerId) affectedVolunteerIds.add(previousWinnerId);
        if (decision.winningVolunteerId) affectedVolunteerIds.add(decision.winningVolunteerId);

        for (const volunteerId of affectedVolunteerIds) {
          const assignedDonationIds = await DonationStateModel.find({ assignedVolunteerId: volunteerId })
            .session(session)
            .distinct("donationId");
          await VolunteerStateModel.findOneAndUpdate(
            { volunteerId },
            {
              volunteerId,
              status: assignedDonationIds.length > 0 ? "assigned" : "available",
              assignedDonationIds,
            },
            { upsert: true, session }
          );
        }

        // Every volunteer who ever claims a donation gets a VolunteerState
        // record, even a losing one — but only the volunteer on *this*
        // triggering event can possibly be missing one: everyone else already
        // got theirs created back when their own claim was first processed.
        const triggeringVolunteerId = triggeringEvent.volunteerId ?? undefined;
        if (triggeringVolunteerId && !affectedVolunteerIds.has(triggeringVolunteerId)) {
          await VolunteerStateModel.updateOne(
            { volunteerId: triggeringVolunteerId },
            { $setOnInsert: { volunteerId: triggeringVolunteerId, status: "available", assignedDonationIds: [] } },
            { upsert: true, session }
          );
        }

        const created = await AuditLogModel.create(
          [
            {
              eventId: triggeringEvent.eventId,
              donationId,
              decision: decision.decision,
              decidingFactor: decision.decidingFactor,
              resolution: decision.resolution,
              winningEventId: decision.winningEventId,
              winningVolunteerId: decision.winningVolunteerId,
              evidence: decision.evidence.map((event) => ({
                eventId: event.eventId,
                volunteerId: event.volunteerId ?? null,
                source: event.source,
                pickupTime: event.pickupTime,
                timestamp: event.timestamp,
              })),
              timestamp: decisionTime,
            },
          ],
          { session }
        );
        auditEntry = created[0];
      });
    } finally {
      await session.endSession();
    }

    return auditEntry as AuditLogDocument;
  });
}
