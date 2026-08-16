import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuditLogPanel } from "../AuditLogPanel";
import type { AuditLogEntry } from "../../api/types";

const entry: AuditLogEntry = {
  eventId: "e-3",
  donationId: "d-1",
  decision: "Volunteer v-1 (event e-3) is assigned to donation d-1.",
  decidingFactor: "temporal_proximity",
  resolution: "Resolved by temporal proximity: the winning claim's pickup time was closest.",
  winningEventId: "e-3",
  winningVolunteerId: "v-1",
  evidence: [
    { eventId: "e-2", volunteerId: "v-2", source: "web", pickupTime: "2026-08-16T12:10:00.000Z", timestamp: "2026-08-16T09:10:00.000Z" },
    { eventId: "e-3", volunteerId: "v-1", source: "mobile", pickupTime: "2026-08-16T12:02:00.000Z", timestamp: "2026-08-16T09:12:00.000Z" },
  ],
  timestamp: "2026-08-16T09:12:01.000Z",
};

describe("AuditLogPanel", () => {
  it("renders a row with time, event ID, donation, decision, and resolution", () => {
    render(
      <AuditLogPanel
        title="Recent Audit Log"
        entries={[entry]}
        loading={false}
        error={null}
        onReload={vi.fn()}
        onSelectEntry={vi.fn()}
        emptyMessage="none"
      />
    );

    expect(screen.getByText("Recent Audit Log")).toBeInTheDocument();
    expect(screen.getByText("e-3")).toBeInTheDocument();
    expect(screen.getByText("d-1")).toBeInTheDocument();
    expect(screen.getByText(/is assigned to donation d-1/)).toBeInTheDocument();
    expect(screen.getByText(/Resolved by temporal proximity/)).toBeInTheDocument();
  });

  it("calls onSelectEntry when Details is clicked", () => {
    const onSelectEntry = vi.fn();
    render(
      <AuditLogPanel
        title="Recent Audit Log"
        entries={[entry]}
        loading={false}
        error={null}
        onReload={vi.fn()}
        onSelectEntry={onSelectEntry}
        emptyMessage="none"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    expect(onSelectEntry).toHaveBeenCalledWith(entry);
  });

  it("shows the provided empty message when there are no entries", () => {
    render(
      <AuditLogPanel
        title="Recent Audit Log"
        entries={[]}
        loading={false}
        error={null}
        onReload={vi.fn()}
        onSelectEntry={vi.fn()}
        emptyMessage="No conflicts yet."
      />
    );
    expect(screen.getByText("No conflicts yet.")).toBeInTheDocument();
  });
});
