import type { Request, Response } from "express";
import { VolunteerStateModel } from "../models/VolunteerState";

/** Read-only listing of current volunteer assignment state. */
export async function listVolunteers(_req: Request, res: Response): Promise<void> {
  const volunteers = await VolunteerStateModel.find({}).sort({ volunteerId: 1 }).lean();
  res.status(200).json({ volunteers });
}
