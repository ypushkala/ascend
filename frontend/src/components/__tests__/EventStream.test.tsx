import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EventStream } from "../EventStream";
import type { AuditLogEntry } from "../../api/types";

const claimEntry: AuditLogEntry = {
  eventId: "e-1",
  donationId: "d-1",
  decision: "Volunteer v-1 (event e-1) is assigned to donation d-1.",
  decidingFactor: "none",
  resolution: "Only one volunteer claim was available.",
  winningEventId: "e-1",
  winningVolunteerId: "v-1",
  evidence: [{ eventId: "e-1", volunteerId: "v-1", source: "mobile", pickupTime: "t", timestamp: "2026-08-16T09:00:00.000Z" }],
  timestamp: "2026-08-16T09:00:01.000Z",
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

describe("EventStream", () => {
  it("shows LIVE when polling is healthy and renders claim + non-claim events", () => {
    render(
      <EventStream
        entries={[claimEntry, nonClaimEntry]}
        loading={false}
        error={null}
        onReload={vi.fn()}
        onSelectEntry={vi.fn()}
        isLive
      />
    );

    expect(screen.getByText("LIVE")).toBeInTheDocument();
    expect(screen.getByText("e-1")).toBeInTheDocument();
    expect(screen.getByText("v-1")).toBeInTheDocument();
    expect(screen.getByText("e-0")).toBeInTheDocument();
    expect(screen.getByText(/No volunteer has claimed/)).toBeInTheDocument();
  });

  it("does not show LIVE when the underlying poll has an error", () => {
    render(
      <EventStream entries={[]} loading={false} error="boom" onReload={vi.fn()} onSelectEntry={vi.fn()} isLive={false} />
    );
    expect(screen.queryByText("LIVE")).not.toBeInTheDocument();
  });

  it("calls onSelectEntry when a row is clicked", () => {
    const onSelectEntry = vi.fn();
    render(
      <EventStream entries={[claimEntry]} loading={false} error={null} onReload={vi.fn()} onSelectEntry={onSelectEntry} isLive />
    );

    fireEvent.click(screen.getByText("e-1"));
    expect(onSelectEntry).toHaveBeenCalledWith(claimEntry);
  });
});
