import type { AuditLogEntry } from "../api/types";

interface Props {
  title: string;
  entries: AuditLogEntry[];
  loading: boolean;
  error: string | null;
  onReload: () => void;
  onSelectEntry: (entry: AuditLogEntry) => void;
  emptyMessage: string;
  limit?: number;
}

const COLUMN_COUNT = 6;

function formatTime(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function AuditLogPanel({ title, entries, loading, error, onReload, onSelectEntry, emptyMessage, limit = 25 }: Props) {
  const rows = entries.slice(0, limit);

  return (
    <section className="panel">
      <header className="panel-header">
        <h2>{title}</h2>
        <button onClick={onReload}>Refresh</button>
      </header>
      {error && <p className="error">Failed to load audit logs: {error}</p>}
      <div className="table-scroll">
        <table className="operational-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Event ID</th>
              <th>Donation</th>
              <th>Decision</th>
              <th>Resolution</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMN_COUNT} className="table-empty">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && !error && rows.length === 0 && (
              <tr>
                <td colSpan={COLUMN_COUNT} className="table-empty">
                  {emptyMessage}
                </td>
              </tr>
            )}
            {rows.map((entry) => (
              <tr key={`${entry.eventId}-${entry.timestamp}`}>
                <td className="mono">{formatTime(entry.timestamp)}</td>
                <td className="mono">{entry.eventId}</td>
                <td className="mono">{entry.donationId}</td>
                <td className="cell-truncate" title={entry.decision}>
                  {entry.decision}
                </td>
                <td className="cell-truncate" title={entry.resolution}>
                  {entry.resolution}
                </td>
                <td>
                  <button className="panel-action" onClick={() => onSelectEntry(entry)} type="button">
                    Details
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
