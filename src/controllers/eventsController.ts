import type { Request, Response } from "express";
import { ingestEvent } from "../services/eventIngestionService";
import { replayEvents } from "../services/replayService";
import { validateReplayQuery } from "../validation/replayValidation";

export async function createEvent(req: Request, res: Response): Promise<void> {
  const result = await ingestEvent(req.body);

  switch (result.outcome) {
    case "invalid":
      res.status(400).json({ error: "Malformed event", details: result.errors });
      return;
    case "duplicate":
      res.status(409).json({
        error: "Duplicate event",
        details: [`eventId '${result.eventId}' has already been processed`],
      });
      return;
    case "created":
      res.status(201).json(result.event);
      return;
  }
}

export async function getReplay(req: Request, res: Response): Promise<void> {
  const validation = validateReplayQuery(req.query as Record<string, unknown>);
  if (!validation.valid) {
    res.status(400).json({ error: "Malformed replay query", details: validation.errors });
    return;
  }

  const state = await replayEvents(validation.data);
  res.status(200).json(state);
}
