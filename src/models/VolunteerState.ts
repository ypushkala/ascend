import { Schema, model, type InferSchemaType } from "mongoose";

const VolunteerStateSchema = new Schema(
  {
    volunteerId: { type: String, required: true, unique: true },
    status: { type: String, required: true, enum: ["available", "assigned"] },
    assignedDonationIds: { type: [String], required: true, default: [] },
  },
  { timestamps: false }
);

export type VolunteerStateDocument = InferSchemaType<typeof VolunteerStateSchema>;

export const VolunteerStateModel = model("VolunteerState", VolunteerStateSchema);
