import type { Request, Response } from "express";
import { DonationStateModel } from "../models/DonationState";

/** Read-only listing of current donation state, as last decided by the conflict engine. */
export async function listDonations(_req: Request, res: Response): Promise<void> {
  const donations = await DonationStateModel.find({}).sort({ donationId: 1 }).lean();
  res.status(200).json({ donations });
}
