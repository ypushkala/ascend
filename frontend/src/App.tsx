import { useMemo, useState } from "react";
import { fetchAuditLogs, fetchDonations, fetchHealth, fetchVolunteers } from "./api/client";
import { usePolling } from "./hooks/usePolling";
import { SystemStatusHeader, type ComponentStatus } from "./components/SystemStatusHeader";
import { KpiStrip } from "./components/KpiStrip";
import { ProcessingPipeline } from "./components/ProcessingPipeline";
import { DonationsPanel } from "./components/DonationsPanel";
import { EventStream } from "./components/EventStream";
import { ConflictHistory } from "./components/ConflictHistory";
import { SystemHealthPanel } from "./components/SystemHealthPanel";
import { IdempotencyCard } from "./components/IdempotencyCard";
import { VolunteersPanel } from "./components/VolunteersPanel";
import { AuditLogPanel } from "./components/AuditLogPanel";
import { ReplayPanel } from "./components/ReplayPanel";
import { DecisionDrawer } from "./components/DecisionDrawer";
import type { AuditLogEntry, Donation } from "./api/types";
import {
  buildEvidenceIndex,
  countAssignedVolunteers,
  countOpenConflicts,
  deriveEventsPerSecond,
  isPossiblyTruncated,
} from "./lib/metrics";
import "./App.css";

const AUDIT_FETCH_LIMIT = 500;
const fetchRecentAuditLogs = () => fetchAuditLogs({ limit: AUDIT_FETCH_LIMIT });

function toComponentStatus(loading: boolean, error: string | null): ComponentStatus {
  if (error) return "offline";
  if (loading) return "unknown";
  return "online";
}

function latestOf(...dates: (Date | null)[]): Date | null {
  const known = dates.filter((d): d is Date => d !== null);
  if (known.length === 0) return null;
  return known.reduce((latest, d) => (d > latest ? d : latest));
}

function App() {
  const donationsPolling = usePolling(fetchDonations);
  const volunteersPolling = usePolling(fetchVolunteers);
  const auditPolling = usePolling(fetchRecentAuditLogs);
  const healthPolling = usePolling(fetchHealth);

  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null);
  const [lastReplayCompletedAt, setLastReplayCompletedAt] = useState<Date | null>(null);

  const donations = donationsPolling.data?.donations ?? [];
  const volunteers = volunteersPolling.data?.volunteers ?? [];
  const auditEntries = useMemo(() => auditPolling.data?.auditLogs ?? [], [auditPolling.data]);
  const conflictEntries = useMemo(() => auditEntries.filter((entry) => entry.evidence.length > 1), [auditEntries]);
  const evidenceIndex = useMemo(() => buildEvidenceIndex(auditEntries), [auditEntries]);

  const apiStatus = toComponentStatus(healthPolling.loading, healthPolling.error);
  const mongoStatus = toComponentStatus(donationsPolling.loading, donationsPolling.error);
  const auditStoreStatus = toComponentStatus(auditPolling.loading, auditPolling.error);

  const eventsPerSecond = deriveEventsPerSecond(auditEntries);
  const lastEventAt = auditEntries[0]?.timestamp ?? null;
  const lastUpdatedAt = latestOf(
    donationsPolling.lastUpdatedAt,
    volunteersPolling.lastUpdatedAt,
    auditPolling.lastUpdatedAt,
    healthPolling.lastUpdatedAt
  );

  const replayStatusLabel = lastReplayCompletedAt
    ? `Last run ${lastReplayCompletedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
    : "Idle";

  function openEntry(entry: AuditLogEntry) {
    setSelectedEntry(entry);
  }

  function openDonation(donation: Donation) {
    const latest = auditEntries.find((entry) => entry.donationId === donation.donationId);
    if (latest) setSelectedEntry(latest);
  }

  function refreshAll() {
    donationsPolling.reload();
    volunteersPolling.reload();
    auditPolling.reload();
    healthPolling.reload();
  }

  return (
    <div className="app">
      <SystemStatusHeader
        apiStatus={apiStatus}
        mongoStatus={mongoStatus}
        lastUpdatedAt={lastUpdatedAt}
        onRefreshAll={refreshAll}
      />

      <KpiStrip
        eventsProcessed={auditEntries.length}
        eventsProcessedTruncated={isPossiblyTruncated(auditEntries, AUDIT_FETCH_LIMIT)}
        eventsPerSecond={eventsPerSecond}
        activeDonations={donations.length}
        assignedVolunteers={countAssignedVolunteers(volunteers)}
        openConflicts={countOpenConflicts(donations)}
        replayStatusLabel={replayStatusLabel}
      />

      <ProcessingPipeline />

      {/* Main operational content */}
      <div className="console-row console-row-even">
        <DonationsPanel
          donations={donations}
          evidenceIndex={evidenceIndex}
          loading={donationsPolling.loading}
          error={donationsPolling.error}
          onReload={donationsPolling.reload}
          onSelectDonation={openDonation}
        />
        <EventStream
          entries={auditEntries}
          loading={auditPolling.loading}
          error={auditPolling.error}
          onReload={auditPolling.reload}
          onSelectEntry={openEntry}
          isLive={!auditPolling.error}
        />
      </div>

      {/* Secondary operational content: conflicts + health */}
      <div className="console-row console-row-wide">
        <ConflictHistory
          entries={conflictEntries}
          loading={auditPolling.loading}
          error={auditPolling.error}
          onReload={auditPolling.reload}
          onSelectEntry={openEntry}
        />
        <SystemHealthPanel
          apiStatus={apiStatus}
          mongoStatus={mongoStatus}
          auditStoreStatus={auditStoreStatus}
          lastEventAt={lastEventAt}
          eventsPerSecond={eventsPerSecond}
        />
      </div>

      {/* Secondary operational content: idempotency + volunteers */}
      <div className="console-row console-row-even">
        <IdempotencyCard
          eventsProcessed={auditEntries.length}
          eventsProcessedTruncated={isPossiblyTruncated(auditEntries, AUDIT_FETCH_LIMIT)}
        />
        <VolunteersPanel
          volunteers={volunteers}
          loading={volunteersPolling.loading}
          error={volunteersPolling.error}
          onReload={volunteersPolling.reload}
        />
      </div>

      <AuditLogPanel
        title="Recent Audit Log"
        entries={auditEntries}
        loading={auditPolling.loading}
        error={auditPolling.error}
        onReload={auditPolling.reload}
        onSelectEntry={openEntry}
        emptyMessage="No decisions recorded yet."
      />

      <ReplayPanel currentDonations={donations} auditEntries={auditEntries} onReplayComplete={setLastReplayCompletedAt} />

      <DecisionDrawer entry={selectedEntry} donations={donations} onClose={() => setSelectedEntry(null)} />
    </div>
  );
}

export default App;
