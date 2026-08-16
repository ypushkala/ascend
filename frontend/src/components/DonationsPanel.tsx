import type { Donation, EvidenceEvent } from "../api/types";
import { StatusBadge } from "./StatusBadge";
import { SourceBadge } from "./SourceBadge";
import { deriveDonationSource, donationStatusLabel } from "../lib/metrics";

interface Props {
  donations: Donation[];
  evidenceIndex: Map<string, EvidenceEvent>;
  loading: boolean;
  error: string | null;
  onReload: () => void;
  onSelectDonation?: (donation: Donation) => void;
}

const COLUMN_COUNT = 6;

function formatPickupTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatLocation(location: Donation["location"]): string {
  if (!location) return "—";
  return `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`;
}

export function DonationsPanel({ donations, evidenceIndex, loading, error, onReload, onSelectDonation }: Props) {
  return (
    <section className="panel">
      <header className="panel-header">
        <h2>Active Donations</h2>
        <button onClick={onReload}>Refresh</button>
      </header>
      {error && <p className="error">Failed to load donations: {error}</p>}
      <div className="table-scroll">
        <table className="operational-table">
          <thead>
            <tr>
              <th>Donation</th>
              <th>Pickup Time</th>
              <th>Location</th>
              <th>Volunteer</th>
              <th>Source</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {loading && donations.length === 0 && (
              <tr>
                <td colSpan={COLUMN_COUNT} className="table-empty">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && donations.length === 0 && (
              <tr>
                <td colSpan={COLUMN_COUNT} className="table-empty">
                  No active donations.
                </td>
              </tr>
            )}
            {donations.map((donation) => (
              <tr
                key={donation.donationId}
                className={onSelectDonation ? "table-row-clickable" : undefined}
                onClick={onSelectDonation ? () => onSelectDonation(donation) : undefined}
              >
                <td className="mono">{donation.donationId}</td>
                <td title={donation.expectedPickupTime ?? undefined}>{formatPickupTime(donation.expectedPickupTime)}</td>
                <td className="mono">{formatLocation(donation.location)}</td>
                <td className="mono">{donation.assignedVolunteerId ?? "—"}</td>
                <td>
                  <SourceBadge source={deriveDonationSource(donation, evidenceIndex)} />
                </td>
                <td>
                  <StatusBadge status={donationStatusLabel(donation)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
