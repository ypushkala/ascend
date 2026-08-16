import { EventModel, type EventDocument } from "../models/Event";
import { validateEventInput } from "../validation/eventValidation";
import { processEvent } from "./eventProcessingService";
import type { AuditLogDocument } from "../models/AuditLog";

const MONGO_DUPLICATE_KEY_ERROR_CODE = 11000;

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === MONGO_DUPLICATE_KEY_ERROR_CODE
  );
}

export type IngestEventResult =
  | { outcome: "invalid"; errors: string[] }
  | { outcome: "duplicate"; eventId: string }
  | { outcome: "created"; event: EventDocument; auditEntry: AuditLogDocument };

/**
 * Full ingestion pipeline: validate -> idempotency check -> persist immutable
 * event -> invoke conflict engine (via processEvent) -> update donation/
 * volunteer state -> persist audit decision. Returns a discriminated result
 * for the controller to translate into an HTTP response.
 */
export async function ingestEvent(rawBody: unknown): Promise<IngestEventResult> {
  const validation = validateEventInput(rawBody);
  if (!validation.valid) {
    return { outcome: "invalid", errors: validation.errors };
  }

  let created: EventDocument;
  try {
    created = await EventModel.create(validation.data);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return { outcome: "duplicate", eventId: validation.data.eventId };
    }
    throw error;
  }

  const auditEntry = await processEvent(created);

  return { outcome: "created", event: created, auditEntry };
}
