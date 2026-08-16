# Real-Time Food Donation Matching

A real-time food donation matching system that processes events from multiple sources and assigns volunteers to donations.

The system is designed to handle duplicate, late, and out-of-order events while keeping the final assignment deterministic and auditable.

## Overview

- A donation is posted, then claimed by zero or more volunteers over time — each claim is an independently-submitted `Event`.
- When more than one volunteer claims the same donation, a deterministic conflict-resolution engine picks exactly one winner. Never more than one active volunteer per donation.
- Events are immutable and persisted; duplicate `eventId`s are rejected with `409`.
- Historical events can be replayed to reconstruct state at any point in time, without touching live state.
- Every decision is written to a persistent audit log with the evidence considered and the rule that decided it.
- A React dashboard gives a read-only operational view over all of the above.

## Features

* Event ingestion through `POST /events`
* Duplicate event detection using `eventId`
* Deterministic volunteer conflict resolution
* Support for late and out-of-order events
* Historical event replay with current-vs-reconstructed comparison
* Persistent audit logs with a decision-trace view
* React operations-console dashboard
* Automated tests (backend, frontend, end-to-end) and reusable test fixtures

## Architecture

```
POST /events                                    GET /events/replay?from=&to=
  |                                                        |
  v                                                        v
validate -> idempotency check                  read Event history in range
  -> persist immutable Event                               |
  |                                                         v
  v                                             reconstructState()  --+
per-donation lock (in-process)                                        |
  |                                                                   |
  v                                                                   |
fetch full Event history for the donation                            |
  |                                                                   |
  v                                                                   |
resolveDonationFromHistory()  <----------- same pure engine ----------+
(src/engine/conflictEngine.ts -- zero deps: no Express, no MongoDB, no HTTP)
  |
  v
[transaction] upsert DonationState + VolunteerState, persist AuditLog entry
  |
  v
201 { the persisted event }
```

The conflict-resolution engine (`src/engine/`) is the single source of truth for every assignment decision — a pure TypeScript module with no framework or database dependency. Both the live event processor (`src/services/eventProcessingService.ts`) and the replay processor (`src/services/replayService.ts`) call the exact same engine functions, so there is only one conflict-resolution algorithm in the codebase. Replay only *reads* the `Event` collection and reconstructs state in memory — it never writes to `DonationState`, `VolunteerState`, or `AuditLog`.

`DonationState`, `VolunteerState`, and `AuditLog` are written together inside a single MongoDB transaction, so a decision is never partially applied. Concurrent events for the *same* donation are additionally serialized by an in-process lock before the transaction starts, avoiding write-conflict retries under contention; different donations still process fully in parallel.

The React frontend contains no decision-making logic — it only renders what the backend returns. The only client-side "logic" is presentational (e.g. a display-only equality check that flags rows where replayed state differs from current state).

## Tech Stack

### Backend

* TypeScript
* Node.js
* Express
* MongoDB (single-node replica set, via Mongoose)

### Frontend

* React
* TypeScript
* Vite

### Testing

* Jest, Supertest, `mongodb-memory-server` (backend)
* Vitest, React Testing Library (frontend components)
* Playwright + a real Chromium browser (frontend end-to-end)

No Kafka, Redis, RabbitMQ, other databases, or ML/LLM-based decision making is used.

## Project Structure

```text
src/
├── controllers/     thin HTTP handlers, no business logic
├── engine/           pure conflict-resolution engine (zero dependencies)
├── models/            Event, DonationState, VolunteerState, AuditLog
├── routes/
├── services/          ingestion, processing, replay, event mapping
├── validation/
├── app.ts             Express app factory (routes, CORS, error handling)
└── server.ts          process entrypoint

tests/
├── unit/               pure engine tests
├── integration/         Supertest + in-memory Mongo replica set
└── helpers/

fixtures/
└── scenarios/           8 reusable event-stream fixtures

scripts/
├── benchmark.ts          throughput benchmark
├── verifyDashboardApi.ts boots the real API, prints live endpoint responses
└── e2eServer.ts           long-running backend for the Playwright test

frontend/
└── src/
    ├── api/               typed fetch client + types
    ├── components/         dashboard panels, drawer, badges
    ├── hooks/usePolling.ts shared polling hook
    ├── lib/metrics.ts       presentational-only derivations (no decisions)
    └── App.tsx
    e2e/dashboard.spec.ts    Playwright test against the real backend
```

## Requirements

* Node.js
* MongoDB
* npm

MongoDB needs to run as a single-node replica set because the backend uses MongoDB transactions.

## Setup

Clone the repository and install the dependencies:

```bash
git clone git@github.com:ypushkala/ascend.git
cd ascend
npm install
```

### MongoDB

If MongoDB is not installed:

```bash
brew tap mongodb/brew
brew install mongodb-community
```

Start MongoDB with replica-set support:

```bash
mongod --dbpath /path/to/data --replSet rs0
```

In another terminal, initialize the replica set (one-time only — it persists across restarts of the same data directory):

```bash
mongosh --eval "rs.initiate()"
```

The default connection string is:

```text
mongodb://127.0.0.1:27017/food-donation-matching?replicaSet=rs0
```

## Environment variables

Read directly from `process.env` (no `.env` auto-loading on the backend — export the values or prefix the command). Copy `.env.example` for reference.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port for the API |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/food-donation-matching?replicaSet=rs0` | MongoDB connection string — must be a replica set |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated list of browser origins allowed to call the API |

Frontend (`frontend/.env.example`, loaded automatically by Vite):

| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:3000` | Base URL of the backend API |

## Run the backend

Development:

```bash
npm run dev
```

Production build:

```bash
npm run build
npm start
```

Health check:

```text
GET http://localhost:3000/health
```

## Run the frontend

```bash
cd frontend
npm install
npm run dev
```

The Vite development server normally runs at `http://localhost:5173`. The backend only allows the origin(s) listed in `CORS_ORIGIN` (default matches Vite's port), so no proxy config is needed for local development.

## API

### POST `/events`

Adds a new donation event. Pipeline: validate → idempotency check (unique `eventId`) → persist → conflict engine over the donation's full history → update `DonationState`/`VolunteerState` → persist `AuditLog` entry → respond.

```bash
curl -X POST http://localhost:3000/events \
  -H "Content-Type: application/json" \
  -d '{
    "eventId": "evt-101",
    "donationId": "donation-1",
    "volunteerId": "vol-1",
    "pickupTime": "2026-08-16T12:05:00.000Z",
    "location": { "lat": 17.385, "lng": 78.4867 },
    "source": "mobile",
    "timestamp": "2026-08-16T09:05:00.000Z"
  }'
```

Responses:

* `201 Created` — event accepted, returns the persisted event
* `400 Bad Request` — invalid event (body includes `error` and a `details` array)
* `409 Conflict` — `eventId` already exists (the original event is left untouched)

### GET `/events/replay`

Reconstructs donation/volunteer state from historical events, using the same engine as live processing. Read-only — never mutates live state.

```bash
curl "http://localhost:3000/events/replay?from=2026-08-16T09:00:00.000Z&to=2026-08-16T10:00:00.000Z"
```

```json
{
  "donations": [
    {
      "donationId": "donation-1",
      "status": "assigned",
      "assignedVolunteerId": "vol-1",
      "assignedEventId": "evt-101",
      "expectedPickupTime": "2026-08-16T12:00:00.000Z",
      "location": { "lat": 17.385, "lng": 78.4867 },
      "decidingFactor": "none"
    }
  ],
  "volunteers": [{ "volunteerId": "vol-1", "assignedDonationIds": ["donation-1"] }]
}
```

### Dashboard APIs

```text
GET /donations
GET /volunteers
GET /audit-logs?donationId=&limit=
GET /health
```

These are read-only, query already-computed state, and back the React dashboard.

## Conflict resolution

When multiple volunteers claim the same donation, the engine (`src/engine/conflictEngine.ts`) compares claims in order:

1. **Temporal proximity** — closest `pickupTime` to the donation's expected pickup (the `pickupTime` of the chronologically-first event ever recorded for that donation)
2. **Source reliability** — `mobile > web > partner`
3. **Event timestamp** — earlier wins
4. **`eventId`** — final deterministic tie-breaker, only reached if everything else ties

The same input always produces the same output. This logic lives in one place and is used by both live processing and replay.

## Idempotency

Every event has a unique `eventId`, enforced unique at the database level (a MongoDB unique index) — duplicate detection is race-safe under concurrent identical submissions. If the same event is submitted again (even with a different payload), the API returns `409 Conflict` and the original event is not changed. A different `eventId` for the same donation is a new, legitimate event.

## Replay

Replay reads the stored event history and reconstructs donation/volunteer state using the same conflict-resolution engine as live processing, so replaying the same events (in any order, any number of times) always produces the same result. Replay does not update `DonationState`, `VolunteerState`, or `AuditLog`.

## Audit Logs

Each processed event creates an audit record containing:

* `eventId` / `donationId`
* `decision` — English-language outcome (not a coded enum)
* `evidence` — every claim event considered, most-preferred first
* `resolution` — English-language explanation of which rule decided it
* `decidingFactor` — machine-readable tag for the same rule, used for dashboard filtering
* `timestamp`

Browse it via `GET /audit-logs` or the dashboard's Recent Audit Log / Recent Conflict Resolutions panels (the decision-trace drawer shows a full breakdown per decision).

## Test Fixtures

Reusable event-stream scenarios in `fixtures/scenarios/`, covering:

* basic assignment
* duplicate events
* competing volunteers
* out-of-order events
* temporal proximity ties
* source reliability ties
* timestamp ties
* replay consistency

## Testing

Backend tests (spins up its own in-memory MongoDB replica set — no external service needed):

```bash
npm test
```

Frontend component tests:

```bash
cd frontend
npm test
```

Frontend end-to-end test (real Chromium browser against a real backend):

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

## Performance

Target: **~100 events/sec** on a local machine. Run the benchmark with:

```bash
npm run benchmark
```

It boots the real Express app against an in-memory MongoDB replica set and drives it over real HTTP:

| Scenario | Throughput |
|---|---|
| Baseline, serial | ~280–330 req/s |
| Baseline, concurrent (20) | ~690–860 req/s |
| Duplicate-heavy (all rejected 409) | ~2700–3400 req/s |
| Conflict-heavy (20 donations × 50 competing claims) | ~300–480 req/s |
| Out-of-order submission | ~780–990 req/s |

All scenarios clear the target comfortably.

## Known limitations

- **`expectedPickupTime` is a derived interpretation.** The spec doesn't define how a donation's expected pickup is set independently of volunteer claims; this implementation uses the `pickupTime` of the chronologically-first event recorded for the donation — deterministic and order-independent, but a judgment call.
- **The per-donation lock is process-local**, coordinating concurrent requests within a single Node.js process, not across multiple instances (no distributed-coordination service is permitted by the constraints). Running multiple server instances behind a load balancer would fall back to MongoDB's own write-conflict retries for cross-instance contention — correct, just less efficient.
- **MongoDB must run as a replica set**, even for local single-developer use. A one-time `rs.initiate()` after starting `mongod --replSet rs0`, as documented above.
- **Duplicate-event counts aren't exposed by the API.** The dashboard's Idempotency card shows real processed-event counts but "Duplicates detected" honestly reads "Not available" — 409 rejections aren't persisted anywhere queryable.
- **Audit output lives in MongoDB**, not as static exported files — browse it via `GET /audit-logs` or the dashboard.

## License

This project was built as part of a full-stack systems project.
# ascend
