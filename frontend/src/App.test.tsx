import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import * as client from "./api/client";

vi.mock("./api/client", () => ({
  fetchDonations: vi.fn(),
  fetchVolunteers: vi.fn(),
  fetchAuditLogs: vi.fn(),
  fetchReplay: vi.fn(),
  fetchHealth: vi.fn(),
}));

describe("App", () => {
  it("renders the operations console sections, wired to the API", async () => {
    vi.mocked(client.fetchDonations).mockResolvedValue({
      donations: [
        {
          donationId: "d-1",
          status: "assigned",
          assignedVolunteerId: "v-1",
          assignedEventId: "e-1",
          expectedPickupTime: "2026-08-16T12:00:00.000Z",
          location: { lat: 37.7749, lng: -122.4194 },
          decidingFactor: "none",
          lastDecisionAt: "2026-08-16T09:00:00.000Z",
        },
      ],
    });
    vi.mocked(client.fetchVolunteers).mockResolvedValue({
      volunteers: [{ volunteerId: "v-1", status: "assigned", assignedDonationIds: ["d-1"] }],
    });
    vi.mocked(client.fetchAuditLogs).mockResolvedValue({
      auditLogs: [
        {
          eventId: "e-1",
          donationId: "d-1",
          decision: "Volunteer v-1 (event e-1) is assigned to donation d-1.",
          decidingFactor: "none",
          resolution: "Only one volunteer claim was available.",
          winningEventId: "e-1",
          winningVolunteerId: "v-1",
          evidence: [
            {
              eventId: "e-1",
              volunteerId: "v-1",
              source: "mobile",
              pickupTime: "2026-08-16T12:00:00.000Z",
              timestamp: "2026-08-16T09:00:00.000Z",
            },
          ],
          timestamp: "2026-08-16T09:00:01.000Z",
        },
      ],
    });
    vi.mocked(client.fetchHealth).mockResolvedValue({ status: "ok" });

    render(<App />);

    expect(screen.getByText("FoodMatch Engine")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Active Donations" })).toBeInTheDocument();
    expect(screen.getByText(/Live Event Stream/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recent Conflict Resolutions" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "System Health" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Idempotency" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Volunteer Assignments" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recent Audit Log" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Event Replay" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Event Processing Pipeline" })).toBeInTheDocument();

    await waitFor(() => expect(client.fetchDonations).toHaveBeenCalled());
    await waitFor(() => expect(client.fetchVolunteers).toHaveBeenCalled());
    await waitFor(() => expect(client.fetchAuditLogs).toHaveBeenCalled());
    await waitFor(() => expect(client.fetchHealth).toHaveBeenCalled());

    expect(await screen.findAllByText("d-1")).not.toHaveLength(0);

    // The single-claim entry has no contention, so Recent Conflict Resolutions stays empty.
    await waitFor(() => expect(screen.getByText(/no competing claims recorded/i)).toBeInTheDocument());

    // System status reflects successful API/Mongo reads.
    await waitFor(() => expect(screen.getAllByText("Engine Online").length).toBeGreaterThan(0));
  });
});
