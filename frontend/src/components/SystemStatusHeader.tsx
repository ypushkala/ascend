export type ComponentStatus = "online" | "offline" | "unknown";

function statusLabel(status: ComponentStatus, onlineLabel: string, offlineLabel: string): string {
  if (status === "unknown") return "Checking…";
  return status === "online" ? onlineLabel : offlineLabel;
}

export function StatusPill({
  status,
  onlineLabel,
  offlineLabel,
}: {
  status: ComponentStatus;
  onlineLabel: string;
  offlineLabel: string;
}) {
  return (
    <span className={`status-pill status-pill-${status}`}>
      <span className="status-dot" aria-hidden="true" />
      {statusLabel(status, onlineLabel, offlineLabel)}
    </span>
  );
}

interface Props {
  apiStatus: ComponentStatus;
  mongoStatus: ComponentStatus;
  lastUpdatedAt: Date | null;
  onRefreshAll: () => void;
}

export function SystemStatusHeader({ apiStatus, mongoStatus, lastUpdatedAt, onRefreshAll }: Props) {
  return (
    <header className="system-header">
      <div className="system-header-title">
        <h1>FoodMatch Engine</h1>
        <p className="muted">Real-time donation matching &amp; conflict resolution</p>
      </div>
      <div className="system-header-status">
        <StatusPill status={apiStatus} onlineLabel="Engine Online" offlineLabel="Engine Offline" />
        <StatusPill status={mongoStatus} onlineLabel="MongoDB Online" offlineLabel="MongoDB Unavailable" />
        {lastUpdatedAt && (
          <span className="last-updated">
            Updated {lastUpdatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </span>
        )}
        <button className="refresh-button" onClick={onRefreshAll}>
          Refresh
        </button>
      </div>
    </header>
  );
}
