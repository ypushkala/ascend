import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConflictHistory } from "../ConflictHistory";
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
    { eventId: "e-3", volunteerId: "v-1", source: "mobile", pickupTime: "2026-08-16T12:02:00.000Z", timestamp: "2026-08-16T09:12:00.000Z" },
    { eventId: "e-2", volunteerId: "v-2", source: "web", pickupTime: "2026-08-16T12:10:00.000Z", timestamp: "2026-08-16T09:10:00.000Z" },
  ],
  timestamp: "2026-08-16T09:12:01.000Z",
};

describe("ConflictHistory", () => {
  it("shows both candidates, a VS divider, and marks the winner", () => {
    render(
      <ConflictHistory entries={[entry]} loading={false} error={null} onReload={vi.fn()} onSelectEntry={vi.fn()} />
    );

    expect(screen.getByText("VS")).toBeInTheDocument();
    expect(screen.getByText("✓ selected")).toBeInTheDocument();
    expect(screen.getByText("v-1")).toBeInTheDocument();
    expect(screen.getByText("v-2")).toBeInTheDocument();
    expect(screen.getByText("Temporal proximity")).toBeInTheDocument();
  });

  it("calls onSelectEntry when a conflict card is clicked", () => {
    const onSelectEntry = vi.fn();
    render(
      <ConflictHistory entries={[entry]} loading={false} error={null} onReload={vi.fn()} onSelectEntry={onSelectEntry} />
    );

    fireEvent.click(screen.getByText("VS").closest("button")!);
    expect(onSelectEntry).toHaveBeenCalledWith(entry);
  });

  it("shows an empty state when there are no conflicts", () => {
    render(<ConflictHistory entries={[]} loading={false} error={null} onReload={vi.fn()} onSelectEntry={vi.fn()} />);
    expect(screen.getByText(/no competing claims recorded/i)).toBeInTheDocument();
  });
});
