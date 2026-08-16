import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DecisionDrawer } from "../DecisionDrawer";
import type { AuditLogEntry, Donation } from "../../api/types";

const claimEntry: AuditLogEntry = {
  eventId: "e-3",
  donationId: "d-1",
  decision: "Volunteer v-1 (event e-3) is assigned to donation d-1.",
  decidingFactor: "temporal_proximity",
  resolution: "Resolved by temporal proximity.",
  winningEventId: "e-3",
  winningVolunteerId: "v-1",
  evidence: [
    { eventId: "e-3", volunteerId: "v-1", source: "mobile", pickupTime: "2026-08-16T12:02:00.000Z", timestamp: "2026-08-16T09:12:00.000Z" },
  ],
  timestamp: "2026-08-16T09:12:01.000Z",
};

const nonClaimEntry: AuditLogEntry = {
  eventId: "e-0",
  donationId: "d-1",
  decision: "No volunteer has claimed donation d-1 yet.",
  decidingFactor: "none",
  resolution: "No claim events were available for evaluation.",
  winningEventId: null,
  winningVolunteerId: null,
  evidence: [],
  timestamp: "2026-08-16T08:59:00.000Z",
};

const donations: Donation[] = [
  {
    donationId: "d-1",
    status: "assigned",
    assignedVolunteerId: "v-1",
    assignedEventId: "e-3",
    expectedPickupTime: "2026-08-16T12:00:00.000Z",
    location: { lat: 37.7749, lng: -122.4194 },
    decidingFactor: "temporal_proximity",
    lastDecisionAt: "2026-08-16T09:12:01.000Z",
  },
];

describe("DecisionDrawer", () => {
  it("renders nothing when there is no selected entry", () => {
    const { container } = render(<DecisionDrawer entry={null} donations={[]} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows full event inspector fields for a claim event, with a cross-referenced donation location", () => {
    render(<DecisionDrawer entry={claimEntry} donations={donations} onClose={vi.fn()} />);

    expect(screen.getByText("Decision Trace")).toBeInTheDocument();
    expect(screen.getAllByText("d-1").length).toBeGreaterThan(0);
    expect(screen.getByText(/37.7749, -122.4194/)).toBeInTheDocument();
    expect(screen.getByText("Temporal proximity")).toBeInTheDocument();
  });

  it("honestly reports missing fields for a non-claim (founding) event", () => {
    render(<DecisionDrawer entry={nonClaimEntry} donations={donations} onClose={vi.fn()} />);
    expect(screen.getByText(/did not carry a volunteer claim/i)).toBeInTheDocument();
  });

  it("calls onClose when the close button is clicked", () => {
    const onClose = vi.fn();
    render(<DecisionDrawer entry={claimEntry} donations={donations} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onClose).toHaveBeenCalled();
  });
});
