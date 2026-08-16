import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DonationsPanel } from "../DonationsPanel";
import type { Donation, EvidenceEvent } from "../../api/types";

const donation: Donation = {
  donationId: "d-1",
  status: "assigned",
  assignedVolunteerId: "v-1",
  assignedEventId: "e-2",
  expectedPickupTime: "2026-08-16T12:00:00.000Z",
  location: { lat: 37.7749, lng: -122.4194 },
  decidingFactor: "none",
  lastDecisionAt: "2026-08-16T09:05:00.000Z",
};

const emptyIndex = new Map<string, EvidenceEvent>();

describe("DonationsPanel", () => {
  it("renders a row per donation with its assigned volunteer and derived source", () => {
    const index = new Map<string, EvidenceEvent>([
      ["e-2", { eventId: "e-2", volunteerId: "v-1", source: "mobile", pickupTime: "t", timestamp: "t" }],
    ]);

    render(
      <DonationsPanel donations={[donation]} evidenceIndex={index} loading={false} error={null} onReload={vi.fn()} />
    );

    expect(screen.getByText("d-1")).toBeInTheDocument();
    expect(screen.getByText("v-1")).toBeInTheDocument();
    expect(screen.getByText("Assigned")).toBeInTheDocument();
    expect(screen.getByText("MOBILE")).toBeInTheDocument();
  });

  it("labels an unclaimed donation as Awaiting volunteer", () => {
    render(
      <DonationsPanel
        donations={[{ ...donation, status: "unclaimed", assignedVolunteerId: null }]}
        evidenceIndex={emptyIndex}
        loading={false}
        error={null}
        onReload={vi.fn()}
      />
    );
    expect(screen.getByText("Awaiting volunteer")).toBeInTheDocument();
  });

  it("shows a compact empty state row when there are no donations", () => {
    render(<DonationsPanel donations={[]} evidenceIndex={emptyIndex} loading={false} error={null} onReload={vi.fn()} />);
    expect(screen.getByText(/no active donations/i)).toBeInTheDocument();
  });

  it("shows an error message when loading fails", () => {
    render(
      <DonationsPanel donations={[]} evidenceIndex={emptyIndex} loading={false} error="network down" onReload={vi.fn()} />
    );
    expect(screen.getByText(/network down/i)).toBeInTheDocument();
  });
});
