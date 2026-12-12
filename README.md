# Fourgo platform

> **Setup status and remaining to-dos: see [`SETUP.md`](SETUP.md).**

Fourgo is a cargo-van marketplace for local moving in Algeria. Customers book a van at a fixed price, drivers get
offers live and are paid per job, and route chaining fills the empty return trip.

This repository is a pnpm + Turborepo monorepo:

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 16 app: customer web app (PWA), driver web app, ops console, and the whole API |
| `apps/driver` | Flutter driver app (Riverpod 3, go_router, live socket, background GPS, offline outbox) |
| `packages/core` | Shared domain logic: geo, pricing, types, and the API contract (zod) |
| `packages/db` | Postgres + PostGIS schema (Drizzle), migrations, connection pool |
| `packages/services` | Adapters for SMS codes, road routing, card payments, file storage, Redis, scheduling |

## Architecture

```
 Customer web / PWA ─┐                         ┌─ Neon Postgres 16 + PostGIS (jobs, drivers, GiST spatial indexes)
 Ops console ────────┼─ HTTPS ─▶ Next.js API ──┼─ Upstash Redis (pub/sub for live events, rate limits, OTP, caches)
 Flutter driver app ─┘          on Vercel      ├─ Vercel Blob (proof photos, documents)
        ▲                          │           ├─ Vercel Queues (20 s offer timeouts) + Schedules (1-min sweep)
        └──── WebSocket /api/ws ◀──┘           └─ Twilio Verify · Mapbox/OSRM · Chargily Pay (CIB / Edahabia)
```

- **Dispatch.** A "now" booking runs `dispatch()`, which locks the job row (`SELECT … FOR UPDATE`) and asks PostGIS
  for the nearest free, approved, online driver with a fresh GPS fix (`ST_DWithin` plus `<->` on a GiST index).
  It sends the offer over the WebSocket and queues a check for 20 seconds later in Vercel Queues. A decline or an
  expired offer moves to the next driver, and the search radius grows from 6 km to 40 km over about 4 minutes.
  A partial unique index guarantees one active job per driver, so two accepts can never both win.
- **Live updates.** Every write publishes an event to Redis. The publish happens only after the transaction
  commits, so a client never refetches stale data. Each WebSocket instance subscribes to the channels its clients
  need (`job:<id>`, `driver:<id>`, `user:<id>`, `ops`). GPS comes in over the same socket and is fanned out to
  the customer and the ops map. The web app revalidates its data on each event; polling is only a slow fallback.
- **Payments.** A card booking redirects to Chargily Pay. The webhook's HMAC signature is verified on the raw body,
  and each delivery is applied exactly once (`webhook_events`). Matching starts only after the payment is confirmed.
- **Security.**
  - Sessions are opaque tokens; only their SHA-256 is stored. The same token works as the web cookie and as the
    app's bearer token, and suspending a driver revokes all of their sessions.
  - Login codes are rate-limited: 1 SMS per 30 seconds, 5 per hour, and 5 wrong tries lock the number for 15 minutes.
  - Uploads are checked by their first bytes, not just the declared file type.
  - Every request body is validated with zod.
  - Concurrent edits are caught with optimistic versioning, which returns a 409 conflict.

## Run locally

Prerequisites: Node 22.13+, pnpm 10, Docker (for Postgres + PostGIS and Redis), Flutter 3.32+ for the driver app.

```bash
pnpm install
pnpm db:up                                 # Postgres 16 + PostGIS and Redis in Docker
cp .env.example apps/web/.env.local        # defaults: console SMS (code 123456), mock card page, local storage
pnpm db:seed                               # migrations + demo data
pnpm dev                                   # http://localhost:3000  (Next.js + WebSocket server)
```

| Demo account | Phone | Code |
| --- | --- | --- |
| Customer (Amina) | 0550 00 00 01 | 123456 |
| Driver (Yacine, real driver flow) | 0660 00 00 01 | 123456 |
| Ops admin | 0770 00 00 01 | 123456 |

With `SIMULATOR=1`, 30 demo drivers stay online around Algiers. They accept offers and drive the job through every
status using the same code paths as real drivers. The simulator is refused in production unless you force it on.

```bash
pnpm test                                  # unit tests (pricing, contract, payments signature, OTP limits, routing)
BASE=http://localhost:3000 pnpm --filter @fourgo/web e2e   # 15 end-to-end checks against a running server
```

## Deploy (Vercel + Marketplace)

1. Import the repo into Vercel and set **Root Directory = `apps/web`**. `apps/web/vercel.ts` configures:
   - the build, with migrations run first;
   - the region, `fra1` (Frankfurt, same city as the Neon database);
   - the WebSocket function at `/api/ws` (300 s on Hobby, 800 s on Pro; clients reconnect);
   - the Vercel Queues consumer for the `dispatch` topic;
   - the sweep schedule (every 15 min on Hobby, every minute on Pro).
2. Add the integrations from the Vercel Marketplace. Each one sets its own env vars:
   - **Neon** sets `DATABASE_URL`. Create the database in an EU region; PostGIS is enabled by the first migration.
   - **Upstash Redis** sets `REDIS_URL`. Use the TCP `rediss://` URL, because pub/sub needs it.
   - **Vercel Blob** sets `BLOB_READ_WRITE_TOKEN`.
3. Set the remaining variables:

| Variable | Production value |
| --- | --- |
| `APP_URL` | `https://<your domain>` (used for payment return links and webhooks) |
| `SMS_PROVIDER` | `twilio`, plus `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SID` |
| `ROUTING_PROVIDER` | `mapbox` + `MAPBOX_TOKEN`, or `osrm` + `OSRM_URL` (a self-hosted Algeria extract) |
| `PAYMENTS_PROVIDER` | `chargily` + `CHARGILY_SECRET_KEY` (`test_sk_…` first, then `live_sk_…`) |
| `STORAGE_PROVIDER` | `blob` |
| `SCHEDULER` | `queue` (the default on Vercel) |
| `CRON_SECRET` | any long random string |

4. In the Chargily dashboard, set the webhook URL to `https://<domain>/api/payments/webhook`.

Every adapter fails closed: the console SMS provider, the mock payments page and the simulator all refuse to run
when `NODE_ENV=production` unless a matching `ALLOW_*` / `SIMULATOR_IN_PRODUCTION` flag is set, which is meant for
staging demos only.

## Flutter driver app

See `apps/driver/README.md`. In short:

```bash
cd apps/driver && ./tool/setup.sh
flutter run --dart-define=API_URL=http://10.0.2.2:3000
```

## CI

`.github/workflows/ci.yml` runs two jobs:
- **Web.** Typecheck, lint and unit tests, then migrations and seed against PostGIS + Redis service containers,
  a production build, and the end-to-end script against the built server.
- **Driver app.** `flutter analyze` and `flutter test`.
