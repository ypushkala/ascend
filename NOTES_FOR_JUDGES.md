# Notes for judges

## What did you build?

A real-time food donation matching backend + dashboard. Donation events arrive from
mobile/web/partner sources, possibly late, duplicate, or out of order. When more than one
volunteer claims the same donation, a deterministic conflict-resolution engine — pure
TypeScript, no framework/DB dependency — picks exactly one winner using a fixed priority order
(temporal proximity → source reliability → event timestamp → `eventId` as final tie-breaker).
Every decision is written to a persistent audit log with the evidence considered. Historical
events can be replayed to reconstruct state at any point in time without touching live state,
using the *same* engine as live processing — there's only one conflict-resolution algorithm in
the codebase, not two that could drift apart. `DonationState`/`VolunteerState`/`AuditLog` writes
are wrapped in a MongoDB transaction, with an in-process per-donation lock to keep concurrent
claims on the same donation from racing each other. The React dashboard is a read-only
operations console over all of this — it never makes a decision itself.

## How did you use AI tools?

Built with Claude Code, working phase by phase (backend scaffold → conflict engine → idempotency
→ replay → dashboard → performance/hardening → this submission pass). Each phase was reviewed
and tested before moving to the next rather than generating the whole thing in one pass. AI
proposed implementations and I steered architecture decisions, caught and fixed a real bug
(build output path mismatch that silently broke `npm start`), caught a genuine performance
regression introduced by adding transactions (concurrent conflict-heavy load dropped throughput
below target from write-conflict retries — fixed with an in-process per-donation lock, verified
by re-running the benchmark), and made the judgment calls the spec left open (e.g. how a
donation's "expected pickup time" is derived, documented in the README's Known Limitations).

## Extra features beyond the core requirements

- Full operations-console dashboard: live KPI strip, event stream, a "recent conflict
  resolutions" view with a side-by-side candidate comparison, decision-trace drawer, system
  health, idempotency visibility — all backed by real API data, no fabricated metrics.
- Cross-collection MongoDB transactions for write consistency, on top of the base idempotency
  requirement.
- Playwright end-to-end test that drives a real browser against a real backend, in addition to
  the unit/integration/component test suites.
- A throughput benchmark script (`npm run benchmark`) with results for baseline, duplicate-heavy,
  conflict-heavy, and out-of-order workloads, not just a single number.
