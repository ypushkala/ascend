import type { AuditLogEntry } from "../api/types";
import { SourceBadge } from "./SourceBadge";

interface Props {
  entries: AuditLogEntry[];
  loading: boolean;
  error: string | null;
  onReload: () => void;
  onSelectEntry: (entry: AuditLogEntry) => void;
  isLive: boolean;
  limit?: number;
}

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function EventStream({ entries, loading, error, onReload, onSelectEntry, isLive, limit = 15 }: Props) {
  const recent = entries.slice(0, limit);

  return (
    <section className="panel">
      <header className="panel-header">
        <h2>
          Live Event Stream
          {isLive && (
            <span className="live-indicator">
              <span className="live-dot" aria-hidden="true" /> LIVE
            </span>
          )}
        </h2>
        <button onClick={onReload}>Refresh</button>
      </header>
      {loading && recent.length === 0 && <p className="muted">Loading…</p>}
      {error && <p className="error">Failed to load events: {error}</p>}
      {!loading && !error && recent.length === 0 && <p className="muted empty-state">No events processed yet.</p>}
      {recent.length > 0 && (
        <ul className="event-stream">
          {recent.map((entry) => {
            const triggering = entry.evidence.find((e) => e.eventId === entry.eventId);
            return (
              <li key={`${entry.eventId}-${entry.timestamp}`}>
                <button className="event-stream-row" onClick={() => onSelectEntry(entry)} type="button">
                  <span className="event-stream-time mono">{formatTime(entry.timestamp)}</span>
                  <span className="event-stream-id mono">{entry.eventId}</span>
                  <span className="event-stream-donation mono">{entry.donationId}</span>
                  <SourceBadge source={triggering?.source ?? null} />
                  <span className="event-stream-volunteer mono">{triggering?.volunteerId ?? "—"}</span>
                  <span className="event-stream-decision">{entry.decision}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
