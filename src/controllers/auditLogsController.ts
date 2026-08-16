import type { Request, Response } from "express";
import { AuditLogModel } from "../models/AuditLog";

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 1000;

/** Read-only listing of persisted audit decisions, newest first. Optionally filtered by donationId. */
export async function listAuditLogs(req: Request, res: Response): Promise<void> {
  const { donationId, limit: limitParam } = req.query;

  const query: Record<string, unknown> = {};
  if (typeof donationId === "string" && donationId.trim().length > 0) {
    query.donationId = donationId;
  }

  let limit = DEFAULT_LIMIT;
  if (typeof limitParam === "string" && limitParam.trim().length > 0) {
    const parsed = Number(limitParam);
    if (Number.isFinite(parsed) && parsed > 0) {
      limit = Math.min(Math.trunc(parsed), MAX_LIMIT);
    }
  }

  const entries = await AuditLogModel.find(query).sort({ timestamp: -1 }).limit(limit).lean();
  res.status(200).json({ auditLogs: entries });
}
