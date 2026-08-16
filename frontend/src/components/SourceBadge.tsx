import type { EventSource } from "../api/types";

export function SourceBadge({ source }: { source: EventSource | string | null | undefined }) {
  if (!source) return <span className="source-badge source-badge-unknown">—</span>;
  return <span className={`source-badge source-badge-${source}`}>{source.toUpperCase()}</span>;
}
