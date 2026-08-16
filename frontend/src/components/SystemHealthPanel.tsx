import type { ComponentStatus } from "./SystemStatusHeader";
import { StatusPill } from "./SystemStatusHeader";

interface Props {
  apiStatus: ComponentStatus;
  mongoStatus: ComponentStatus;
  auditStoreStatus: ComponentStatus;
  lastEventAt: string | null;
  eventsPerSecond: number | null;
}

function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

export function SystemHealthPanel({ apiStatus, mongoStatus, auditStoreStatus, lastEventAt, eventsPerSecond }: Props) {
  return (
    <section className="panel">
      <header className="panel-header">
        <h2>System Health</h2>
      </header>

      <div className="health-grid">
        <div className="health-row">
          <span>API</span>
          <StatusPill status={apiStatus} onlineLabel="Online" offlineLabel="Offline" />
        </div>
        <div className="health-row">
          <span>MongoDB</span>
          <StatusPill status={mongoStatus} onlineLabel="Connected" offlineLabel="Unavailable" />
        </div>
        <div className="health-row">
          <span>Event Processor</span>
          <span className="muted">— (no dedicated health signal exposed)</span>
        </div>
        <div className="health-row">
          <span>Audit Store</span>
          <StatusPill status={auditStoreStatus} onlineLabel="Connected" offlineLabel="Unavailable" />
        </div>
      </div>

      <dl className="trace-fields">
        <dt>Last event</dt>
        <dd>{formatTime(lastEventAt)}</dd>
        <dt>Processing latency</dt>
        <dd>— (not exposed by the API)</dd>
        <dt>Throughput</dt>
        <dd>{eventsPerSecond === null ? "—" : `${eventsPerSecond.toFixed(2)} events/sec (trailing 60s)`}</dd>
      </dl>
    </section>
  );
}
