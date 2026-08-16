import { Schema, model, type InferSchemaType } from "mongoose";

const LocationSchema = new Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const DonationStateSchema = new Schema(
  {
    donationId: { type: String, required: true, unique: true },
    status: { type: String, required: true, enum: ["unclaimed", "assigned"] },
    assignedVolunteerId: { type: String, default: null },
    assignedEventId: { type: String, default: null },
    expectedPickupTime: { type: Date, default: null },
    location: { type: LocationSchema, default: null },
    decidingFactor: { type: String, required: true },
    lastDecisionAt: { type: Date, required: true },
  },
  { timestamps: false }
);

export type DonationStateDocument = InferSchemaType<typeof DonationStateSchema>;

export const DonationStateModel = model("DonationState", DonationStateSchema);
