const STAGES = ["Ingest", "Normalize", "Dedupe", "Conflict Check", "Resolve", "State Update", "Audit"];

/**
 * Static, presentational summary of the backend pipeline (validate ->
 * idempotency check -> persist -> conflict engine -> state update -> audit,
 * see src/services/eventProcessingService.ts). Not wired to per-event
 * progress — the API does not expose which stage an event is currently in,
 * so every stage is shown in the same "operational" state rather than
 * implying live per-event tracking.
 */
export function ProcessingPipeline() {
  return (
    <section className="panel panel-compact">
      <header className="panel-header">
        <h2>Event Processing Pipeline</h2>
      </header>
      <div className="pipeline">
        {STAGES.map((stage, index) => (
          <div className="pipeline-stage-wrapper" key={stage}>
            <span className="pipeline-stage">
              <span className="pipeline-dot" aria-hidden="true" />
              {stage}
            </span>
            {index < STAGES.length - 1 && <span className="pipeline-connector" aria-hidden="true" />}
          </div>
        ))}
      </div>
    </section>
  );
}
