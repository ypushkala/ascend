import { useState } from "react";
import { fetchReplay } from "../api/client";
import type { AuditLogEntry, Donation, ReplayState } from "../api/types";
import { StatusBadge } from "./StatusBadge";
import { donationStatusLabel } from "../lib/metrics";

interface Props {
  currentDonations: Donation[];
  /** Already-loaded live audit entries, used only to show how many fell within the replayed range — not part of the replay response itself. */
  auditEntries: AuditLogEntry[];
  onReplayComplete?: (completedAt: Date) => void;
}

export function ReplayPanel({ currentDonations, auditEntries, onReplayComplete }: Props) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [result, setResult] = useState<ReplayState | null>(null);
  const [eventsInRange, setEventsInRange] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runReplay() {
    setLoading(true);
    setError(null);
    try {
      const fromIso = from ? new Date(from).toISOString() : undefined;
      const toIso = to ? new Date(to).toISOString() : undefined;
      const replayed = await fetchReplay({ from: fromIso, to: toIso });
      setResult(replayed);

      const fromMs = fromIso ? Date.parse(fromIso) : -Infinity;
      const toMs = toIso ? Date.parse(toIso) : Infinity;
      const count = auditEntries.filter((e) => {
        const t = Date.parse(e.timestamp);
        return t >= fromMs && t <= toMs;
      }).length;
      setEventsInRange(count);

      onReplayComplete?.(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setResult(null);
      setEventsInRange(null);
    } finally {
      setLoading(false);
    }
  }

  const currentById = new Map(currentDonations.map((d) => [d.donationId, d]));

  return (
    <section className="panel panel-hero" id="event-replay">
      <header className="panel-header">
        <div>
          <h2>Event Replay</h2>
          <p className="muted panel-subtitle">Reconstruct system state from historical events.</p>
        </div>
      </header>

      <div className="replay-controls">
        <label>
          From
          <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button onClick={runReplay} disabled={loading}>
          {loading ? "Replaying…" : "Run Replay"}
        </button>
      </div>

      {error && <p className="error">Replay failed: {error}</p>}

      {result && (
        <>
          <div className="replay-summary">
            <span>
              <strong>{result.donations.length}</strong> donation(s) reconstructed
            </span>
            <span>
              <strong>{result.volunteers.length}</strong> volunteer(s) reconstructed
            </span>
            {eventsInRange !== null && (
              <span>
                <strong>{eventsInRange}</strong> event(s) in range <span className="muted">(from live audit log)</span>
              </span>
            )}
          </div>
          <p className="muted">Live state is never modified by replay — this is a read-only reconstruction.</p>

          <div className="table-scroll">
            <table className="operational-table">
              <thead>
                <tr>
                  <th>Donation</th>
                  <th>Current State</th>
                  <th>Reconstructed State</th>
                  <th>Match</th>
                </tr>
              </thead>
              <tbody>
                {result.donations.length === 0 && (
                  <tr>
                    <td colSpan={4} className="table-empty">
                      No donations existed in this range.
                    </td>
                  </tr>
                )}
                {result.donations.map((donation) => {
                  const current = currentById.get(donation.donationId);
                  const matches = (current?.assignedVolunteerId ?? null) === donation.assignedVolunteerId;
                  return (
                    <tr key={donation.donationId} className={matches ? undefined : "row-diverges"}>
                      <td className="mono">{donation.donationId}</td>
                      <td className="mono">
                        {current ? (
                          <>
                            <span>{current.assignedVolunteerId ?? "—"}</span>{" "}
                            <StatusBadge status={donationStatusLabel(current)} />
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="mono">
                        <span>{donation.assignedVolunteerId ?? "—"}</span>{" "}
                        <StatusBadge status={donationStatusLabel(donation)} />
                      </td>
                      <td>{matches ? <span className="match-ok">✓ match</span> : <span className="match-diff">⚠ differs</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <h3>Reconstructed Volunteers</h3>
          {result.volunteers.length === 0 ? (
            <p className="muted empty-state">No volunteer held an assignment in this range.</p>
          ) : (
            <ul className="reconstructed-volunteers">
              {result.volunteers.map((v) => (
                <li key={v.volunteerId} className="mono">
                  {v.volunteerId}: {v.assignedDonationIds.join(", ")}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
