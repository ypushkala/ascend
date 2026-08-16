import type { FilterQuery } from "mongoose";
import { reconstructState } from "../engine/conflictEngine";
import type { ReconstructedState } from "../engine/types";
import { EventModel, type EventDocument } from "../models/Event";
import { toClaimEvent } from "./eventMapper";

export interface ReplayRange {
  from?: Date;
  to?: Date;
}

/**
 * Replays historical events within [from, to] and reconstructs donation and
 * volunteer state purely from that event set, using the same conflict
 * engine as live processing. Read-only: never writes to DonationState,
 * VolunteerState, or AuditLog, so live/current state is never mutated.
 */
export async function replayEvents(range: ReplayRange): Promise<ReconstructedState> {
  const query: FilterQuery<EventDocument> = {};
  if (range.from || range.to) {
    query.timestamp = {};
    if (range.from) query.timestamp.$gte = range.from;
    if (range.to) query.timestamp.$lte = range.to;
  }

  const historyDocs = await EventModel.find(query).lean();
  const history = historyDocs.map(toClaimEvent);

  return reconstructState(history);
}
