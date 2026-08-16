import { Schema, model, type InferSchemaType } from "mongoose";
import { EVENT_SOURCES } from "../engine/types";

export { EVENT_SOURCES };

const LocationSchema = new Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const EventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true },
    donationId: { type: String, required: true, index: true },
    volunteerId: { type: String, required: false },
    pickupTime: { type: Date, required: true },
    location: { type: LocationSchema, required: true },
    source: { type: String, required: true, enum: EVENT_SOURCES },
    timestamp: { type: Date, required: true },
  },
  { timestamps: false }
);

export type EventDocument = InferSchemaType<typeof EventSchema>;

export const EventModel = model("Event", EventSchema);
