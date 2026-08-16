interface KpiItem {
  label: string;
  value: string;
  hint?: string;
}

export interface KpiStripProps {
  eventsProcessed: number;
  eventsProcessedTruncated: boolean;
  eventsPerSecond: number | null;
  activeDonations: number;
  assignedVolunteers: number;
  openConflicts: number;
  replayStatusLabel: string;
}

export function KpiStrip({
  eventsProcessed,
  eventsProcessedTruncated,
  eventsPerSecond,
  activeDonations,
  assignedVolunteers,
  openConflicts,
  replayStatusLabel,
}: KpiStripProps) {
  const items: KpiItem[] = [
    {
      label: "Events Processed",
      value: `${eventsProcessed}${eventsProcessedTruncated ? "+" : ""}`,
      hint: eventsProcessedTruncated ? "showing most recent page" : undefined,
    },
    {
      label: "Events/sec",
      value: eventsPerSecond === null ? "—" : eventsPerSecond.toFixed(2),
      hint: eventsPerSecond === null ? "no recent activity" : "trailing 60s",
    },
    { label: "Active Donations", value: String(activeDonations) },
    { label: "Assigned Volunteers", value: String(assignedVolunteers) },
    { label: "Open Conflicts", value: String(openConflicts), hint: "resolved via tie-break" },
    { label: "Duplicate Events", value: "—", hint: "not exposed by the API" },
    { label: "Replay Status", value: replayStatusLabel },
  ];

  return (
    <div className="kpi-strip">
      {items.map((item) => (
        <div className="kpi-card" key={item.label}>
          <span className="kpi-label">{item.label}</span>
          <span className="kpi-value">{item.value}</span>
          {item.hint && <span className="kpi-hint">{item.hint}</span>}
        </div>
      ))}
    </div>
  );
}
