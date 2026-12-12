# Fourgo: setup tracker

One place for everything that's set up, and everything still to do before launch.
Tick items as you go, and keep this file up to date in the repo.

Last updated: 12 Dec 2026

---

## ✅ Done

| What | Details |
| --- | --- |
| GitHub repo | `houcemzenakhra/fourgo` (private), branch `main`, full history pushed |
| Neon project | `fourgo` · id `long-dawn-29860698` · AWS eu-central-1 (Frankfurt) · Postgres 16 |
| Database `fourgo` | PostGIS enabled; every table, index and constraint from `packages/db/migrations/0000_init.sql` is applied and recorded in `drizzle.__drizzle_migrations`, so deploys only run new migrations |
| Neon branch `preview` | `br-wispy-lake-bgevk0f3`, a copy of production's schema that preview deployments use, so testing never touches real data |
| Vercel project | `fourgo` · id `prj_qLWZkMYYVxCMG5mlrwMo3o2kxjTF` · team `houcemzenakhras-projects` · root folder `apps/web` · Next.js · Fluid compute · functions in `fra1` (Frankfurt) |
| Preview protection | Preview URLs require a Vercel login (Vercel Authentication) |
| Blob store | `fourgo-uploads` (fra1), connected to the project; `BLOB_READ_WRITE_TOKEN` is set automatically |
| Env vars | see the table below |
| Deploy config | `apps/web/vercel.ts`: migrations run before every build; Vercel Queues consumer for `dispatch`; sweep schedule every 15 min (Hobby limit); WebSocket at `/api/ws` |
| First build | `dpl_4w99…` failed at deploy: a 1-minute schedule isn't allowed on Hobby. Fixed in `bfbbd9c` (sweep every 15 min) |
| Working preview | `dpl_EBJmdmMyAGZmfDaR7su4uxcycyXJ` · https://fourgo-git-main-houcemzenakhras-projects.vercel.app (behind your Vercel login) · functions in fra1, database reachable |
| Production | **No successful production deployment yet.** Promote the preview, or push to `main` after step 1, once steps 2–3 are done |

### Environment variables already in Vercel

| Variable | Production | Preview | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Neon `main` (pooled) | Neon `preview` (pooled) | sensitive |
| `CRON_SECRET` | ✓ | ✓ | sensitive; protects `/api/cron/sweep` |
| `BLOB_READ_WRITE_TOKEN` | ✓ | ✓ | added by the Blob store |
| `STORAGE_PROVIDER` | `blob` | `blob` | |
| `SCHEDULER` | `queue` | `queue` | Vercel Queues for the 20 s offer timeouts |
| `ROUTING_PROVIDER` | `estimate` | `estimate` | switch to `mapbox` once you have a token (below) |
| `SMS_PROVIDER` | `twilio` | `twilio` | **login fails until the Twilio keys are added** |
| `PAYMENTS_PROVIDER` | `chargily` | `chargily` | **card payment fails until the Chargily key is added** (cash bookings work) |
| `DB_POOL_MAX` | `5` | `5` | connections per function instance |

---

## 🔲 You need to do (I can't do these from here)

### 1. Connect GitHub to the Vercel project, so every push deploys (2 min)
Vercel → project **fourgo** → Settings → Git → **Connect Git Repository** → pick `houcemzenakhra/fourgo`.
If the repo isn't listed, install or extend the Vercel GitHub app for it: GitHub → Settings → Applications →
Vercel → Repository access.
Why you: this tool connection can create projects but can't attach a repo to an existing one.

### 2. Add Redis (Upstash) (2 min, free tier is enough to start)
Vercel → project **fourgo** → Storage → Create / Connect → **Upstash for Redis** → region **eu-central-1
(Frankfurt)** → connect to *Production* and *Preview*.
This adds Upstash's own variables. Fourgo reads one URL, so also add:
- `REDIS_URL` = the **TCP** URL from the Upstash console, in the form `rediss://default:<password>@<host>:6379`
  (not the REST URL, because live updates need pub/sub).

Why you: installing a Marketplace integration means accepting Upstash's terms in your account.
Without Redis, live updates (offers, tracking, chat) only reach users connected to the same server instance,
and rate limits reset on every instance.

### 3. Twilio Verify, for SMS login codes (15 min)
1. Create a Twilio account, then Verify → Services → Create, named "Fourgo", with a 6-digit code.
2. Check that Algeria (+213) is enabled under Verify → Settings → Geo permissions.
3. In Vercel env (Production + Preview) add: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` (mark it sensitive),
   `TWILIO_VERIFY_SID`.
4. Redeploy.

Why you: it needs your identity, a payment method, and acceptance of Twilio's terms.

### 4. Chargily Pay, for CIB / Edahabia (30 min, longer for live approval)
1. Create an account at chargily.com and take the **test** secret key (`test_sk_…`).
2. In Vercel env add `CHARGILY_SECRET_KEY` (sensitive).
3. In the Chargily dashboard set the webhook URL to `https://<your production domain>/api/payments/webhook`.
4. Test a card booking end to end, then submit your business documents for **live** mode and swap in
   `live_sk_…`.

Why you: merchant onboarding needs your business documents.

### 5. Set `APP_URL` once you have a domain
- If you add a custom domain (e.g. `fourgo.dz`): Vercel → Settings → Domains, then set
  `APP_URL=https://fourgo.dz`. It's used for payment return links and webhooks.
- If you don't, the app uses the `*.vercel.app` production URL automatically.

### 6. Tell me the phone number for your ops admin account
Production starts empty: no demo data and no admin user. Send me your number (`05…`/`06…`/`07…`) and I'll
create the admin user in the production database. Then log in at `/login` and you'll land on `/admin`.

### 7. Roads and ETAs (optional, recommended before launch)
Create a Mapbox account, make a public token, and add `MAPBOX_TOKEN`. Then set `ROUTING_PROVIDER=mapbox`.
Until then prices use straight-line distance × 1.35, which is fine for testing but undercounts mountain roads.

### 8. Flutter driver app (your machine)
```bash
cd apps/driver && ./tool/setup.sh
flutter run --dart-define=API_URL=https://<production domain>
flutter analyze && flutter test
```
This was not compiled in my workspace (no Flutter SDK there), so the first `flutter analyze` is the real
check. Test background GPS on a real Android phone (Xiaomi / Samsung battery savers kill background
services; add a "disable battery optimisation" prompt if needed).

### 9. Before real customers
- [ ] Ops admin account created (step 6)
- [ ] Twilio live, codes arrive on Mobilis / Djezzy / Ooredoo numbers
- [ ] Chargily in live mode, with a test payment refunded
- [ ] At least 5 real drivers approved (documents reviewed in `/admin/drivers`)
- [ ] Custom domain plus `APP_URL`
- [ ] Vercel plan: on **Pro**, raise the WebSocket max duration from 300 to 800 s in `apps/web/vercel.ts`
      and `src/app/api/ws/route.ts`
- [ ] Neon: raise history retention on a paid plan (Free keeps 6 h of point-in-time restore)
- [ ] Privacy policy and terms pages (Law 18-07 on personal data in Algeria)
- [ ] Remove "Simulate a declined card" testing: it only exists with `PAYMENTS_PROVIDER=mock`, so nothing to do
      as long as production stays on `chargily`

---

## 🔍 Things to check after the first deploy

- [x] Build succeeds and deploys (preview `dpl_EBJm…`, 12 Dec)
- [x] `/api/nearby` and `/api/routes` return 200 from fra1 (database and PostGIS reachable)
- [x] `/login` renders
- [ ] Production deployment (after Redis and Twilio)
- [ ] Vercel → project → Schedules shows **sweep** every 15 minutes (the Hobby maximum; the first deploy
      failed with `schedules_jitter_exceeds_cadence` on a 1-minute schedule). On Pro, switch to every minute
      with `jitter: 1`. Offer timeouts don't depend on it: they run through Queues.
- [ ] Vercel → Queues shows topic **dispatch** with a consumer
- [ ] After Redis: open the app on two devices and check that a booking's status updates on both without
      refreshing

---

## 🔑 Where secrets live

Never commit these. They live only in Vercel env vars and in the provider consoles.

| Secret | Where to rotate |
| --- | --- |
| Neon role `fourgo_owner` password | Neon → Roles → Reset password, then update `DATABASE_URL` in Vercel (both environments) |
| `CRON_SECRET` | any random string; update it in Vercel |
| Twilio auth token | Twilio console |
| Chargily secret key | Chargily dashboard |
| Blob token | Vercel → Storage → fourgo-uploads |

> The Neon password was shared in this chat while setting things up. Rotate it once everything works
> (Neon → Roles → `fourgo_owner` → Reset password, then paste the new URL into Vercel).

---

## IDs for reference

- Vercel team: `team_vcuI0ixTUPkI2hrrLKUbue10`
- Vercel project: `prj_qLWZkMYYVxCMG5mlrwMo3o2kxjTF`
- Neon project: `long-dawn-29860698` · main branch `br-silent-rice-bgja0b0p` · preview branch `br-wispy-lake-bgevk0f3`
- Blob store: `store_FFsOCqUlWpAQ7Lpm`
