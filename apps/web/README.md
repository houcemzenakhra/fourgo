# Fourgo — Your move, sorted.

Cargo-van marketplace for Algeria: customers book a van in under a minute, van owners get paid jobs with the price shown up front, and **route chaining** keeps vans from driving home empty (for example Annaba → Algiers → Oran → Annaba).

One Next.js project contains:

| Surface | Path | Who |
| --- | --- | --- |
| Marketing site with a 3D hero (three.js) | `/` | Everyone |
| Customer web app (installable PWA) | `/app` | Customers and businesses |
| Driver web console | `/driver` | Van owners (a native Flutter app can be built later on the same API) |
| Ops / admin console | `/admin` | Fourgo operations |
| REST API + live job engine | `/api/*` | All clients |

## Run it

Requires **Node 22.13+** (uses the built-in `node:sqlite`, no database server needed).

```bash
npm install
npm run dev            # http://localhost:3000
# or production
npm run build && npm start
```

The database is created and seeded on first request in `./data/fourgo.db`. Delete the folder (`npm run reset`) to start fresh.

### Demo accounts (OTP code is always `123456` in dev)

| Phone | Who |
| --- | --- |
| 0550000001 | Amina — customer in Hydra, saved places, wallet, history |
| 0550000002 | Karim — business customer (CSV export) |
| 0660000001 | Abderrahman — driver based in Annaba, intercity, route chaining demo |
| 0660000002 | Yacine — driver in Kouba, Algiers (receives live offers) |
| 0770000001 | Sofiane — ops admin |

The login page has one-tap demo buttons.

### 3-minute demo script

1. **Driver:** open a private window, sign in as **Yacine** and go to `/driver`. Tap **Go online**.
2. **Customer:** in another window, sign in as **Amina** and go to **Book a van**. Pick up at *Kouba*, drop off at *Ardis Mall*, choose *Studio* and book.
3. Yacine gets a full-screen **job offer** with a sound and a 20 s countdown. **Swipe to accept.**
4. Walk through the guided flow: *I've arrived* → photos (*Use sample photos*) → *Start trip* → *Arrived at drop-off* → enter the **PIN** shown in Amina's app → *Finish*. Try **Add extra** to see the price-change approval on the customer side.
5. Amina sees live tracking, chat, PIN, the approval modal, then rates and tips on the delivered screen.
6. Sign in as **Abderrahman** and open **Plan my week**. Chains such as *Annaba → Algiers → Oran → Annaba* are ranked by how much they beat driving home empty. Accept one.
7. Sign in as **Sofiane** and open `/admin`: live ops map, driver verification queue, disputes with photo evidence, pricing editor with live preview, corridor board and analytics.

If no real driver is online, simulated drivers accept within ~5 s and the whole move plays out in about 3 minutes (demo clock).

## Features

**Customer**
- Phone + OTP sign-in. You can get a price without an account.
- Address search, *use my location*, *set on map*, saved places, floor / lift / access notes, up to 5 stops
- Quick categories, item list with volume meter, up to 8 photos, van size cards with live prices and a recommended size, helpers
- Now / Schedule (15-min slots, 14 days) / **Flexible & save** (window discount, return-trip corridor discount, shared van per m³)
- Fixed price with breakdown, 10-min price lock, promo codes (`WELCOME`, `FOURGO10`), cash / card / wallet
- Searching animation, no-driver recovery (search wider, bigger van, schedule)
- Live tracking with animated van, ETA, progress timeline, driver card with plate, masked call, chat with photos, share link (`/t/[token]`), safety / SOS
- Drop-off PIN, photo proof, approval of extras, waiting timer
- Delivered screen: rating, tags, tip, favourite driver, receipt, report a problem (dispute), rebook
- **Vans heading your way**: book space on posted routes
- Moves history, CSV export for businesses, wallet top-up, business profile, language (EN / FR / العربية with full RTL), light / dark / system theme
- Installable PWA with a service worker for the offline shell

**Driver**
- Onboarding checklist: 5 documents with camera capture and expiry dates, vehicle form, training lessons with quiz, review status
- Go online / offline, full-screen offer (net earnings first, countdown ring, swipe to accept, sound + vibration)
- Guided job flow: arrived → photos (min 2) → loading → trip → drop-off → PIN + photos → finish. Google Maps / Waze hand-off, free / paid waiting timer, extras request, chat, SOS, cancel
- **Return loads** near the drop-off shown during a job
- **Plan my week**: chain proposals (up to 4 legs) that end near home, with empty-km share, hours, DA/km, chain bonus and gain vs. an empty return. Accepting a chain creates onward capacity automatically when the chain doesn't end at home
- Post a route, sell free m³, add matching jobs
- Job board (scheduled + flexible), earnings chart, balance, instant payout, cash-commission settlement, ratings, badges, corridor preferences

**Ops**
- Live map with online / busy vans, live jobs, demand heat and unmatched alerts
- KPIs: live jobs, match rate under 3 min, GMV, commission, rating
- Jobs table with full timeline, photos, chat, reassign / re-dispatch, refund to wallet, force complete, cancel
- Driver verification with document viewer, approve / reject with reason, suspend
- Disputes with pickup vs. drop-off photo evidence, refunds and driver deductions
- Pricing editor (rate cards, commission, surge, waiting, intercity factor, flexible and corridor discounts) with live quote preview
- Corridor board (demand by direction, imbalance, unsold routes, suggested discount), analytics, customers, audit log

## Architecture

```
src/
  app/                 pages (/, /login, /app, /driver, /admin, /t) and API routes (/api)
  components/          design system (ui.tsx), map (Leaflet), three.js hero, chrome, admin kit
  lib/
    types.ts           shared domain types
    pricing.ts         fare formula (PRD) — shared by server and the admin preview
    geo.ts             places, distances, route curves
    i18n/dict.ts       EN / FR / AR strings
    server/
      db.ts            node:sqlite schema + connection
      seed.ts          demo data (drivers, jobs, flexible intercity jobs, routes, disputes)
      repo.ts          data access
      engine.ts        matching, offers, live positions, job lifecycle, demo simulation
      chain.ts         route-chaining engine (chain search, scoring, acceptance)
      http.ts          sessions (HMAC-signed cookie), route helpers
```

- **Pricing:** `Fare = max(min, base + km·rate + floors·rate + helpers·rate + extras) × surge`. Distance beyond 50 km is billed at the intercity factor. Flexible jobs take the window and corridor discounts (capped at 40%). Commission defaults to 15%. Everything is editable in `/admin/pricing`.
- **Matching:** real drivers get a 20 s exclusive offer, ordered by distance with a radius that widens over time. If nobody accepts, the nearest simulated driver takes it after ~4.5 s. After 5 minutes the job moves to *no driver*.
- **Chaining:** a depth-first search over open flexible jobs within 60 km of the van's next free point. It respects pickup windows and van capacity, and only keeps chains that beat an empty return. Chains are ranked first by whether they end at home, then by gain per hour.

## Going to production

| Area | Now (runs anywhere) | Swap for |
| --- | --- | --- |
| Database | SQLite (`node:sqlite`) | PostgreSQL + PostGIS (same schema, repository layer in `repo.ts`) |
| OTP | Fixed `123456` | SMS provider (set `SMS_PROVIDER`) |
| Payments | Cash, card and wallet simulated | SATIM (CIB / Edahabia) |
| Maps | CARTO / OpenStreetMap tiles, curved route estimates | Google Maps / Directions / Distance Matrix |
| Live updates | Polling every 2–3 s | WebSockets / SSE + Redis |
| Push | In-app + browser notifications | FCM / Web Push (the service worker already handles `push`) |
| Driver app | Responsive web console | Flutter app on the same `/api` (background GPS, full-screen offers) |

Set `FOURGO_SECRET` in production (see `.env.example`).
