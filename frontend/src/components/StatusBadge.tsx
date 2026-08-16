const STATUS_CLASS: Record<string, string> = {
  assigned: "badge badge-assigned",
  Assigned: "badge badge-assigned",
  unclaimed: "badge badge-unclaimed",
  "Awaiting volunteer": "badge badge-unclaimed",
  available: "badge badge-available",
  Reconciled: "badge badge-reconciled",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={STATUS_CLASS[status] ?? "badge"}>{status}</span>;
}
