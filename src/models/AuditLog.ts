import { Schema, model, type InferSchemaType } from "mongoose";
import { EVENT_SOURCES } from "../engine/types";

const EvidenceEventSchema = new Schema(
  {
    eventId: { type: String, required: true },
    volunteerId: { type: String, default: null },
    source: { type: String, required: true, enum: EVENT_SOURCES },
    pickupTime: { type: Date, required: true },
    timestamp: { type: Date, required: true },
  },
  { _id: false }
);

const AuditLogSchema = new Schema(
  {
    eventId: { type: String, required: true, index: true },
    donationId: { type: String, required: true, index: true },
    decision: { type: String, required: true },
    decidingFactor: { type: String, required: true },
    resolution: { type: String, required: true },
    winningEventId: { type: String, default: null },
    winningVolunteerId: { type: String, default: null },
    evidence: { type: [EvidenceEventSchema], required: true, default: [] },
    timestamp: { type: Date, required: true },
  },
  { timestamps: false }
);

export type AuditLogDocument = InferSchemaType<typeof AuditLogSchema>;

export const AuditLogModel = model("AuditLog", AuditLogSchema);
