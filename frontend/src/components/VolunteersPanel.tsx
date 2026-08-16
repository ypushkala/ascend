import type { Volunteer } from "../api/types";
import { StatusBadge } from "./StatusBadge";

interface Props {
  volunteers: Volunteer[];
  loading: boolean;
  error: string | null;
  onReload: () => void;
}

export function VolunteersPanel({ volunteers, loading, error, onReload }: Props) {
  return (
    <section className="panel">
      <header className="panel-header">
        <h2>Volunteer Assignments</h2>
        <button onClick={onReload}>Refresh</button>
      </header>
      {loading && <p className="muted">Loading…</p>}
      {error && <p className="error">Failed to load volunteers: {error}</p>}
      {!loading && !error && volunteers.length === 0 && <p className="muted">No volunteer activity yet.</p>}
      {volunteers.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Volunteer</th>
              <th>Status</th>
              <th>Assigned Donations</th>
            </tr>
          </thead>
          <tbody>
            {volunteers.map((volunteer) => (
              <tr key={volunteer.volunteerId}>
                <td>{volunteer.volunteerId}</td>
                <td>
                  <StatusBadge status={volunteer.status} />
                </td>
                <td>{volunteer.assignedDonationIds.join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
