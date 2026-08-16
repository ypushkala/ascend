import type { AuditLogEntry, Donation, HealthStatus, ReplayState, Volunteer } from "./types";

const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000";

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Request to ${path} failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export function fetchDonations(): Promise<{ donations: Donation[] }> {
  return getJson("/donations");
}

export function fetchVolunteers(): Promise<{ volunteers: Volunteer[] }> {
  return getJson("/volunteers");
}

export function fetchAuditLogs(params?: { donationId?: string; limit?: number }): Promise<{
  auditLogs: AuditLogEntry[];
}> {
  const query = new URLSearchParams();
  if (params?.donationId) query.set("donationId", params.donationId);
  if (params?.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return getJson(`/audit-logs${qs ? `?${qs}` : ""}`);
}

export function fetchHealth(): Promise<HealthStatus> {
  return getJson("/health");
}

export function fetchReplay(params: { from?: string; to?: string }): Promise<ReplayState> {
  const query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  const qs = query.toString();
  return getJson(`/events/replay${qs ? `?${qs}` : ""}`);
}
