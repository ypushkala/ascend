import { test, expect, type Page } from "@playwright/test";

const BACKEND_URL = "http://localhost:3901";

function panelByHeading(page: Page, heading: string) {
  return page.locator("section.panel").filter({ has: page.getByRole("heading", { name: heading, exact: true }) });
}

/**
 * The Replay panel's <input type="datetime-local"> is timezone-naive: typing
 * a value into it and reading it back via `new Date(value)` interprets it in
 * the *local* timezone of whoever's using the browser, not UTC. Converts a
 * UTC instant to the "YYYY-MM-DDTHH:mm" the local wall clock would show, so
 * filling this value round-trips back to the intended UTC instant regardless
 * of the machine's timezone.
 */
function toLocalDatetimeInputValue(isoUtc: string): string {
  const date = new Date(isoUtc);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes()
  )}`;
}

test.describe("Dashboard", () => {
  test("renders live donation/volunteer/audit state and a replay that matches it", async ({ page, request }) => {
    const founding = {
      eventId: "e2e-e1",
      donationId: "e2e-d1",
      pickupTime: "2026-08-16T12:00:00.000Z",
      location: { lat: 37.7749, lng: -122.4194 },
      source: "web",
      timestamp: "2026-08-16T09:00:00.000Z",
    };
    const losingClaim = {
      eventId: "e2e-e2",
      donationId: "e2e-d1",
      volunteerId: "e2e-v1",
      pickupTime: "2026-08-16T12:10:00.000Z",
      location: { lat: 37.7749, lng: -122.4194 },
      source: "mobile",
      timestamp: "2026-08-16T09:10:00.000Z",
    };
    const winningClaim = {
      eventId: "e2e-e3",
      donationId: "e2e-d1",
      volunteerId: "e2e-v2",
      pickupTime: "2026-08-16T12:02:00.000Z",
      location: { lat: 37.7749, lng: -122.4194 },
      source: "web",
      timestamp: "2026-08-16T09:12:00.000Z",
    };

    for (const event of [founding, losingClaim, winningClaim]) {
      const response = await request.post(`${BACKEND_URL}/events`, { data: event });
      expect(response.status()).toBe(201);
    }

    await page.goto("/");

    await expect(page.getByText("FoodMatch Engine")).toBeVisible();
    await expect(page.getByText("Engine Online")).toBeVisible();

    // Active Donations: shows the winner assigned to the donation, resolved via a conflict.
    const donationsPanel = panelByHeading(page, "Active Donations");
    const donationRow = donationsPanel.locator("tbody tr", { hasText: "e2e-d1" });
    await expect(donationRow).toContainText("e2e-v2");
    await expect(donationRow).toContainText("Reconciled");
    await expect(donationRow).toContainText("WEB");

    // Clicking the row opens the Decision Trace drawer.
    await donationRow.click();
    const drawer = page.getByLabel("Decision trace");
    await expect(drawer.getByText("Decision Trace")).toBeVisible();
    await expect(drawer.getByText("Temporal proximity", { exact: true })).toBeVisible();
    await drawer.getByRole("button", { name: "Close" }).click();
    await expect(drawer).not.toBeVisible();

    // Volunteer Assignments: winner is assigned, loser is available.
    const volunteersPanel = panelByHeading(page, "Volunteer Assignments");
    const winnerRow = volunteersPanel.locator("tbody tr", { hasText: "e2e-v2" });
    await expect(winnerRow).toContainText("e2e-d1");
    await expect(winnerRow).toContainText("assigned");
    const loserRow = volunteersPanel.locator("tbody tr", { hasText: "e2e-v1" });
    await expect(loserRow).toContainText("available");

    // Live Event Stream: all three events show up as rows.
    const streamPanel = page.locator("section.panel").filter({ hasText: "Live Event Stream" });
    await expect(streamPanel.getByText("e2e-e1", { exact: true })).toBeVisible();
    await expect(streamPanel.getByText("e2e-e2", { exact: true })).toBeVisible();
    await expect(streamPanel.getByText("e2e-e3", { exact: true })).toBeVisible();
    await expect(streamPanel.getByText("LIVE")).toBeVisible();

    // Recent Audit Log: all three decisions are listed as table rows, with a Details action.
    const auditPanel = panelByHeading(page, "Recent Audit Log");
    await expect(auditPanel.locator("tbody tr")).toHaveCount(3);
    await auditPanel.locator("tbody tr", { hasText: "e2e-e3" }).getByRole("button", { name: "Details" }).click();
    await expect(page.getByLabel("Decision trace").getByText("Decision Trace")).toBeVisible();
    await page.getByLabel("Decision trace").getByRole("button", { name: "Close" }).click();

    // Recent Conflict Resolutions (hero section): only the contested decision, both candidates, winner mark.
    const conflictPanel = panelByHeading(page, "Recent Conflict Resolutions");
    await expect(conflictPanel.locator(".conflict-card")).toHaveCount(1);
    await expect(conflictPanel.getByText("VS")).toBeVisible();
    await expect(conflictPanel.getByText("✓ selected")).toBeVisible();
    await expect(conflictPanel.getByText("Temporal proximity", { exact: true })).toBeVisible();
    await expect(conflictPanel.getByText("View decision trace →")).toBeVisible();

    // System Health reflects a working API/Mongo/audit store.
    const healthPanel = panelByHeading(page, "System Health");
    await expect(healthPanel.getByText("Online")).toBeVisible();
    await expect(healthPanel.getByText("Connected")).toHaveCount(2);

    // Idempotency card is present and honest about what isn't exposed.
    const idempotencyPanel = panelByHeading(page, "Idempotency");
    await expect(idempotencyPanel.getByText("Not available")).toHaveCount(2);

    // Replay: reconstruct the same range and confirm it matches current state.
    const replayPanel = panelByHeading(page, "Event Replay");
    await replayPanel.getByLabel("From").fill(toLocalDatetimeInputValue("2026-08-16T09:00:00.000Z"));
    await replayPanel.getByLabel("To").fill(toLocalDatetimeInputValue("2026-08-16T09:30:00.000Z"));
    await replayPanel.getByRole("button", { name: "Run Replay" }).click();

    await expect(replayPanel.locator(".replay-summary")).toContainText("donation(s) reconstructed");
    const replayRow = replayPanel.locator("tbody tr", { hasText: "e2e-d1" });
    await expect(replayRow).not.toHaveClass(/row-diverges/);
    await expect(replayRow).toContainText("✓ match");
    const cells = await replayRow.locator("td").allTextContents();
    expect(cells.filter((cell) => cell.includes("e2e-v2"))).toHaveLength(2);
  });
});
