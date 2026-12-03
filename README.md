# Slotwise — full-stack appointment booking SaaS

Slotwise lets clients book, reschedule and cancel appointments online, and gives the business one dashboard for its calendar, services, opening hours and time off. The live demo runs for **Tidewater Physio**, a fictional physiotherapy studio.

> Self-initiated portfolio project by Alamgir Ahmed. Not a client project. Tidewater Physio, its staff and its clients are fictional. Demo data resets every day.

- **Live demo:** https://slotwise-booking-saas.vercel.app (one-click demo accounts on the home page)
- **Portfolio case study:** https://portfolio-sigma-one-2gn0jugkzy.vercel.app/projects/slotwise-appointment-booking-saas
- **Written case study:** [docs/CASE-STUDY.md](docs/CASE-STUDY.md)

> **Demo limitations:** accounts and bookings are stored in a real Postgres database, but all demo data (including accounts created by visitors) resets every day. Notifications are in-app only (no email or SMS), and no payments are taken. Use example details only.

![Slotwise home page with live availability](docs/screenshots/desktop-landing.webp)

| Booking | Studio calendar |
|---|---|
| ![Booking page](docs/screenshots/desktop-book.webp) | ![Admin week calendar](docs/screenshots/desktop-calendar-dialog.webp) |

## Features

**Clients**
- Register / sign in (email + password), sign out.
- Browse services, pick a day from a week strip that shows how many times are open, then pick a time. Taken times are shown hatched and struck through.
- Book with an optional note; reschedule to any open time; cancel with an optional reason. Online changes close 2 hours before the start (configurable).
- “My appointments” dashboard with upcoming and history.
- In-app notifications (bell with unread count + notifications page) for confirmations, changes and cancellations, including those made by the studio.

**Studio admin**
- Overview: today’s schedule, upcoming list, key numbers (today, next 7 days, expected takings, 30-day bookings/cancellations, clients).
- Week calendar showing opening hours, breaks and time off; open any appointment to see contact details, move it, cancel it or record the outcome.
- Appointments list with upcoming/past/all tabs, search, status filter and paging.
- Services: add, edit, hide/show (never hard-deleted, so history stays intact); length, cleanup buffer, price, colour.
- Availability: weekly hours with multiple ranges per day (lunch breaks), time off (all day or partial; refused if it would clash with bookings), booking rules (slot interval, minimum notice, how far ahead, max upcoming bookings per client).
- Notified when clients book, move or cancel.

**System**
- Persistent Postgres database; all rules are enforced on the server.
- **No double booking**, enforced twice: the slot engine only offers free times, and Postgres refuses overlapping active appointments with an exclusion constraint on `tstzrange(starts_at, blocked_until)` (the range includes the cleanup buffer). Two requests racing for one slot → one 201, one 409 “just taken”.
- Time-zone correct: the business time zone (America/New_York) is used for hours and display; DST is handled.
- Security: scrypt password hashing, random session tokens stored only as SHA-256 hashes, http-only SameSite cookies, Origin check on every write, login lockout after 5 failed attempts in 15 minutes, role checks on every admin route, 404 (not 403) for other people’s appointments, security headers.
- Responsive from 375 px up; keyboard and screen-reader friendly; loading, empty, success and error states throughout.

## Tech stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, Server Components, Route Handlers), React 19, TypeScript |
| UI | Tailwind CSS 4, self-hosted Bricolage Grotesque + Figtree, lucide icons, native `<dialog>` |
| Data | Postgres — Neon (serverless HTTP driver) in production, PGlite (Postgres in WebAssembly) locally — via Drizzle ORM |
| Validation | Zod on every API input |
| Tests | Vitest (unit + API integration), Playwright + axe-core (browser, accessibility, responsive) |
| Hosting | Vercel (app + daily demo-reset cron), Neon free tier |

## Project structure

```
src/
  app/                 pages (/, /book, /login, /register, /dashboard, /notifications, /admin/*) and /api/* route handlers
  components/          UI (booking flow, slot picker, admin editors, shared UI)
  db/                  schema.ts (Drizzle), migrations/*.sql, migrate.ts, seed.ts, index.ts (driver selection)
  lib/                 slots.ts (pure slot engine), booking.ts (business rules), auth.ts, validation.ts, time.ts, http.ts
  proxy.ts             redirects signed-out visitors away from private pages
scripts/               migrate.ts, seed.ts
tests/                 slots.test.ts, api.test.ts, e2e.py
docs/                  research & requirements, case study, screenshots
```

## API

All responses are JSON. Errors look like `{ "error": { "code", "message", "fields?" } }`.

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/auth/register` · `login` · `logout` | anyone | account and session |
| `POST /api/auth/demo` | anyone (DEMO_MODE) | one-click demo sign-in |
| `GET /api/me` | anyone | current user or `null` |
| `GET /api/services` | anyone | bookable services + business info |
| `GET /api/availability?serviceId&date[&exclude]` | anyone | slots for one day (`open` / `taken` / `past`) |
| `GET /api/availability/summary?serviceId&from&days[&exclude]` | anyone | open-slot count per day |
| `GET /api/bookings` · `POST /api/bookings` | client | own appointments · book |
| `GET /api/bookings/:id` · `PATCH /api/bookings/:id` | owner or admin | `{action: "cancel" \| "reschedule" \| "status"}` |
| `GET` · `PATCH /api/notifications` | signed in | list · mark read |
| `/api/admin/services[/:id]`, `/hours`, `/settings`, `/time-off[/:id]`, `/appointments`, `/stats` | admin | management |
| `GET /api/cron/reset-demo` | Vercel Cron (Bearer `CRON_SECRET`) | daily demo reset |

## Run locally

Requirements: Node.js 20.9+ (22 recommended). No database install needed.

```bash
npm install
cp .env.example .env.local      # DATABASE_URL=pglite:./.pglite, DEMO_MODE=true
npm run dev                     # http://localhost:3000
```

The local PGlite database is created, migrated and filled with demo data on first start. Delete the `.pglite` folder to start fresh.

To use a real Postgres (e.g. Neon) locally, set `DATABASE_URL=postgresql://…` and run `npm run db:migrate` then `npm run db:seed` (the seed **replaces all data**).

## Tests

```bash
npm test                                   # unit tests (slot engine, time zones)
npm run build && npm start                 # in a second terminal, port 3000, using a local/test database
SLOTWISE_URL=http://localhost:3000 npm test   # + API integration tests (28 total)
pip install playwright && playwright install chromium
python3 tests/e2e.py http://localhost:3000    # browser journeys, axe accessibility, responsive overflow
```

Integration and browser tests create accounts and bookings, so never point them at production.

## Deploy (Vercel + Neon, free tiers)

1. Import the repository in Vercel (Framework preset: Next.js, Root Directory: `./`).
2. Add a Neon Postgres database from the Vercel **Storage** tab (Free plan) and connect it to the project; this sets `DATABASE_URL`.
3. Add environment variables: `DEMO_MODE=true` and `CRON_SECRET` (a long random string).
4. Deploy. The `vercel-build` script runs migrations, seeds the demo data if the database is empty, then runs `next build`.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres URL, or `pglite:<folder>` for local |
| `DEMO_MODE` | no | `true` enables demo buttons and the daily reset |
| `CRON_SECRET` | with DEMO_MODE | protects `/api/cron/reset-demo` |
| `SEED_ADMIN_PASSWORD` | no | gives the seeded admin a real password (otherwise random) |
| `NEXT_PUBLIC_SITE_URL` | no | canonical URL (defaults to Vercel’s production URL) |

## Known limits

- Single business and a single calendar (one practitioner/room); no staff-level calendars yet.
- Notifications are in-app only (no email/SMS), by design for a cost-free demo.
- No payments; prices are shown and paid at the studio.
- Browser tests run in Chromium only.
- On the free tier the database sleeps when idle, so the first request after a quiet period can take several seconds.

## License

MIT for the code. Fonts are under the SIL Open Font License.
