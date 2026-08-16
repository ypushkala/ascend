import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReplayPanel } from "../ReplayPanel";
import type { AuditLogEntry, Donation, ReplayState } from "../../api/types";
import { fetchReplay } from "../../api/client";

vi.mock("../../api/client", () => ({
  fetchReplay: vi.fn(),
}));

const currentDonations: Donation[] = [
  {
    donationId: "d-1",
    status: "assigned",
    assignedVolunteerId: "v-current",
    assignedEventId: "e-current",
    expectedPickupTime: "2026-08-16T12:00:00.000Z",
    location: null,
    decidingFactor: "temporal_proximity",
    lastDecisionAt: "2026-08-16T09:05:00.000Z",
  },
];

const auditEntries: AuditLogEntry[] = [
  {
    eventId: "e-current",
    donationId: "d-1",
    decision: "Volunteer v-current (event e-current) is assigned to donation d-1.",
    decidingFactor: "temporal_proximity",
    resolution: "Resolved by temporal proximity.",
    winningEventId: "e-current",
    winningVolunteerId: "v-current",
    evidence: [],
    timestamp: "2026-08-16T09:05:00.000Z",
  },
];

const replayResult: ReplayState = {
  donations: [
    {
      donationId: "d-1",
      status: "assigned",
      assignedVolunteerId: "v-replayed",
      assignedEventId: "e-replayed",
      expectedPickupTime: "2026-08-16T12:00:00.000Z",
      location: null,
      decidingFactor: "temporal_proximity",
    },
  ],
  volunteers: [{ volunteerId: "v-replayed", assignedDonationIds: ["d-1"] }],
};

describe("ReplayPanel", () => {
  it("runs a replay and shows current vs replayed state, flagging divergence", async () => {
    vi.mocked(fetchReplay).mockResolvedValueOnce(replayResult);
    const onReplayComplete = vi.fn();

    render(
      <ReplayPanel
        currentDonations={currentDonations}
        auditEntries={auditEntries}
        onReplayComplete={onReplayComplete}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /run replay/i }));

    await waitFor(() => expect(fetchReplay).toHaveBeenCalled());

    expect(await screen.findByText("v-current")).toBeInTheDocument();
    expect(await screen.findByText("v-replayed")).toBeInTheDocument();

    const row = screen.getByText("d-1").closest("tr");
    expect(row).toHaveClass("row-diverges");
    expect(screen.getByText(/differs/)).toBeInTheDocument();
    expect(onReplayComplete).toHaveBeenCalled();
  });

  it("shows an error message when replay fails", async () => {
    vi.mocked(fetchReplay).mockRejectedValueOnce(new Error("boom"));

    render(<ReplayPanel currentDonations={[]} auditEntries={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /run replay/i }));

    expect(await screen.findByText(/boom/)).toBeInTheDocument();
  });
});
