export type ReplayQueryValidationResult =
  | { valid: true; data: { from?: Date; to?: Date } }
  | { valid: false; errors: string[] };

function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== "string" || value.trim().length === 0) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/** Validates the optional `from`/`to` query params for GET /events/replay. Both are optional; if present, must be valid ISO timestamps and `from` must not be after `to`. */
export function validateReplayQuery(query: Record<string, unknown>): ReplayQueryValidationResult {
  const errors: string[] = [];
  let from: Date | undefined;
  let to: Date | undefined;

  if (query.from !== undefined) {
    const parsed = parseIsoDate(query.from);
    if (!parsed) {
      errors.push("from must be a valid ISO timestamp");
    } else {
      from = parsed;
    }
  }

  if (query.to !== undefined) {
    const parsed = parseIsoDate(query.to);
    if (!parsed) {
      errors.push("to must be a valid ISO timestamp");
    } else {
      to = parsed;
    }
  }

  if (from && to && from.getTime() > to.getTime()) {
    errors.push("from must not be after to");
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, data: { from, to } };
}
