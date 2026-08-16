import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VolunteersPanel } from "../VolunteersPanel";
import type { Volunteer } from "../../api/types";

const volunteer: Volunteer = {
  volunteerId: "v-1",
  status: "assigned",
  assignedDonationIds: ["d-1", "d-2"],
};

describe("VolunteersPanel", () => {
  it("renders a row per volunteer with their assigned donations", () => {
    render(<VolunteersPanel volunteers={[volunteer]} loading={false} error={null} onReload={vi.fn()} />);

    expect(screen.getByText("v-1")).toBeInTheDocument();
    expect(screen.getByText("d-1, d-2")).toBeInTheDocument();
  });

  it("shows an empty state when there is no volunteer activity", () => {
    render(<VolunteersPanel volunteers={[]} loading={false} error={null} onReload={vi.fn()} />);
    expect(screen.getByText(/no volunteer activity yet/i)).toBeInTheDocument();
  });
});
