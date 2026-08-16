import { useEffect } from "react";
import type { AuditLogEntry, DecidingFactor, Donation } from "../api/types";
import { SourceBadge } from "./SourceBadge";

const FACTOR_LABEL: Record<DecidingFactor, string> = {
  temporal_proximity: "Temporal proximity",
  source_reliability: "Source reliability",
  event_timestamp: "Event timestamp",
  event_id: "Event ID (final tie-breaker)",
  none: "No contention — single claim",
};

interface Props {
  entry: AuditLogEntry | null;
  /** Used only to look up a donation's location as a labeled cross-reference — event evidence does not carry location. */
  donations: Donation[];
  onClose: () => void;
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString();
}

export function DecisionDrawer({ entry, donations, onClose }: Props) {
  useEffect(() => {
    if (!entry) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entry, onClose]);

  if (!entry) return null;

  const triggeringEvent = entry.evidence.find((e) => e.eventId === entry.eventId);
  const donation = donations.find((d) => d.donationId === entry.donationId);

  return (
    <div className="drawer-overlay" role="presentation" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Decision trace"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="drawer-header">
          <h2>Decision Trace</h2>
          <button onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <dl className="trace-fields">
          <dt>Donation</dt>
          <dd className="mono">{entry.donationId}</dd>
          <dt>Triggering event</dt>
          <dd className="mono">{entry.eventId}</dd>
          <dt>Decision time</dt>
          <dd>{formatDateTime(entry.timestamp)}</dd>
        </dl>

        <h3>Event Inspector</h3>
        {triggeringEvent ? (
          <dl className="trace-fields">
            <dt>Event ID</dt>
            <dd className="mono">{triggeringEvent.eventId}</dd>
            <dt>Donation ID</dt>
            <dd className="mono">{entry.donationId}</dd>
            <dt>Volunteer ID</dt>
            <dd className="mono">{triggeringEvent.volunteerId ?? "—"}</dd>
            <dt>Source</dt>
            <dd>
              <SourceBadge source={triggeringEvent.source} />
            </dd>
            <dt>Event timestamp</dt>
            <dd>{formatDateTime(triggeringEvent.timestamp)}</dd>
            <dt>Pickup time</dt>
            <dd>{formatDateTime(triggeringEvent.pickupTime)}</dd>
            <dt>Location</dt>
            <dd>
              {donation?.location
                ? `${donation.location.lat.toFixed(4)}, ${donation.location.lng.toFixed(4)} (from donation record)`
                : "— (not available)"}
            </dd>
          </dl>
        ) : (
          <p className="muted">
            This event did not carry a volunteer claim, so it is not included in the audit evidence list — only
            donation, event ID, and decision time are available for it.
          </p>
        )}

        <h3>Candidate assignments considered</h3>
        {entry.evidence.length === 0 ? (
          <p className="muted empty-state">No competing claims were on record at this decision.</p>
        ) : (
          <ul className="candidate-list">
            {entry.evidence.map((candidate) => (
              <li key={candidate.eventId} className={candidate.eventId === entry.winningEventId ? "candidate-winner-row" : undefined}>
                {candidate.eventId === entry.winningEventId && <span className="candidate-check">✓ </span>}
                <span className="mono">{candidate.volunteerId ?? "—"}</span> · pickup{" "}
                {new Date(candidate.pickupTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ·{" "}
                <SourceBadge source={candidate.source} /> · <span className="mono">{candidate.eventId}</span>
              </li>
            ))}
          </ul>
        )}

        <h3>Resolution</h3>
        <p>
          <strong>{FACTOR_LABEL[entry.decidingFactor]}</strong>
        </p>
        <p className="muted">{entry.resolution}</p>

        <h3>Winner</h3>
        <p className="mono">
          {entry.winningVolunteerId ?? "—"} {entry.winningEventId ? `(event ${entry.winningEventId})` : ""}
        </p>

        <h3>Decision</h3>
        <p>{entry.decision}</p>
      </aside>
    </div>
  );
}
