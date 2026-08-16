interface Props {
  eventsProcessed: number;
  eventsProcessedTruncated: boolean;
}

/**
 * The backend enforces idempotency at the database level (a unique index on
 * eventId; duplicate submissions get 409) but does not persist or expose a
 * counter of rejected duplicates anywhere the frontend can read — so those
 * fields are honestly shown as unavailable rather than guessed at.
 */
export function IdempotencyCard({ eventsProcessed, eventsProcessedTruncated }: Props) {
  return (
    <section className="panel panel-compact">
      <header className="panel-header">
        <h2>Idempotency</h2>
      </header>
      <dl className="trace-fields">
        <dt>Events processed</dt>
        <dd>
          {eventsProcessed}
          {eventsProcessedTruncated ? "+" : ""}
        </dd>
        <dt>Duplicates detected</dt>
        <dd>Not available</dd>
        <dt>Recent duplicate</dt>
        <dd>Not available</dd>
      </dl>
      <p className="muted panel-footnote">Duplicate eventId → 409 (not counted by the API).</p>
    </section>
  );
}
