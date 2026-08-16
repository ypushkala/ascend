import { Fragment } from "react";
import type { AuditLogEntry, DecidingFactor } from "../api/types";
import { SourceBadge } from "./SourceBadge";

interface Props {
  entries: AuditLogEntry[];
  loading: boolean;
  error: string | null;
  onReload: () => void;
  onSelectEntry: (entry: AuditLogEntry) => void;
}

const FACTOR_LABEL: Record<DecidingFactor, string> = {
  temporal_proximity: "Temporal proximity",
  source_reliability: "Source reliability",
  event_timestamp: "Event timestamp",
  event_id: "Event ID (final tie-breaker)",
  none: "No contention",
};

function formatTime(value: string): string {
  return new Date(value).toLocaleString();
}

function formatPickup(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function ConflictHistory({ entries, loading, error, onReload, onSelectEntry }: Props) {
  return (
    <section className="panel panel-hero">
      <header className="panel-header">
        <div>
          <h2>Recent Conflict Resolutions</h2>
          <p className="muted panel-subtitle">Donations with more than one competing claim.</p>
        </div>
        <button onClick={onReload}>Refresh</button>
      </header>

      {loading && entries.length === 0 && <p className="muted">Loading…</p>}
      {error && <p className="error">Failed to load conflict history: {error}</p>}
      {!loading && !error && entries.length === 0 && (
        <p className="empty-state">No competing claims recorded.</p>
      )}

      {entries.length > 0 && (
        <div className="conflict-list">
          {entries.map((entry) => (
            <button
              key={`${entry.eventId}-${entry.timestamp}`}
              className="conflict-card"
              onClick={() => onSelectEntry(entry)}
              type="button"
            >
              <div className="conflict-card-head">
                <span className="mono">{entry.donationId}</span>
                <span className="muted">{formatTime(entry.timestamp)}</span>
              </div>

              <div className="candidate-row">
                {entry.evidence.map((candidate, index) => (
                  <Fragment key={candidate.eventId}>
                    {index === 1 && <span className="candidate-vs">VS</span>}
                    <div
                      className={`candidate ${candidate.eventId === entry.winningEventId ? "candidate-winner" : ""}`}
                    >
                      {candidate.eventId === entry.winningEventId && <span className="candidate-check">✓ selected</span>}
                      <span className="candidate-volunteer mono">{candidate.volunteerId ?? "—"}</span>
                      <span className="candidate-meta">{formatPickup(candidate.pickupTime)} pickup</span>
                      <span className="candidate-meta mono">{candidate.eventId}</span>
                      <SourceBadge source={candidate.source} />
                    </div>
                  </Fragment>
                ))}
              </div>

              <div className="conflict-resolution">
                <strong>{FACTOR_LABEL[entry.decidingFactor]}</strong>
                <span className="muted"> — {entry.resolution}</span>
              </div>

              <div className="conflict-card-footer panel-action">View decision trace →</div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
