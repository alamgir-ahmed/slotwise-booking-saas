# 01 — Research, requirements and plan

## Research summary

Reviewed how established schedulers (Calendly, Acuity Scheduling, Cal.com, Square Appointments, SimplyBook.me) and scheduling best-practice articles handle self-service booking. Recurring patterns worth adopting:

| Pattern | Why it matters | In Slotwise |
|---|---|---|
| Self-service reschedule/cancel | The most-requested feature; avoids phone tag | Client dashboard, both actions, with a notice cut-off |
| Service list with length, price and description first | Clients self-select the right appointment | Step 1 of the booking flow |
| Day picker that signals availability before you click | Saves dead-end clicks on full days | Week strip with “N open”, hatched when full |
| Cleanup buffers between appointments | Real studios need turnover time | Per-service buffer, protected by the DB constraint |
| Minimum notice and booking horizon | Stops last-minute surprises and far-future clutter | Business rules editable by the admin |
| Confirmations and change notices | Trust that the booking “took” | In-app notifications (email/SMS out of scope: cost) |
| Admin calendar with hours and time off visible | Staff reason about the day visually | Week view; closed time and time off hatched |

Technical research: the robust way to prevent double booking under concurrency in Postgres is an **exclusion constraint** on a time range (`EXCLUDE USING gist (tstzrange(start, end) WITH &&)`), scoped with a `WHERE` clause so cancelled rows don’t block. An app-level check alone has a race window.

## Scope

**Roles:** visitor (browse availability), client (book and manage own appointments), admin (manage everything). One business, one calendar (single practitioner/room).

**In scope:** everything listed in the README “Features”.

**Out of scope (documented):** payments, email/SMS, multiple staff calendars, recurring appointments, external calendar sync, multi-tenant sign-up.

## Key rules

- Slots start every N minutes (default 15) inside weekly opening ranges; the whole service must fit before closing.
- A slot is taken if `[start, end + buffer)` overlaps any non-cancelled appointment or time off.
- Clients: book ≥ 2 h ahead, up to 60 days ahead, max 5 upcoming bookings; change/cancel online until 2 h before.
- Admins: can move/cancel any time; can record completed/no-show only after the start time.
- Time off can’t be added over existing bookings.

## Architecture

- Next.js App Router. Server components read through `src/lib/*` directly; the browser mutates through `/api/*` route handlers. All rules live in `src/lib/booking.ts`; the slot maths is a pure, unit-tested module (`src/lib/slots.ts`).
- Postgres schema: `users`, `sessions`, `auth_attempts`, `business_settings`, `services`, `weekly_hours`, `time_off`, `appointments` (with the overlap constraint), `notifications`.
- Auth: scrypt hashes; 32-byte random session tokens in an http-only cookie, stored hashed; sessions revocable server-side.
- Drivers: Neon serverless HTTP in production (no connection pooling problems on serverless), PGlite locally and in tests (real Postgres, zero install).

## Design direction

- Subject: a physiotherapy studio’s calendar. Cool grey canvas, deep harbour-teal brand, marigold reserved for “your pick”.
- One signature device: **hatching means unavailable** — taken slots, full days, closed hours and time off all share it, from the logo mark to the admin calendar.
- Ticket-stub appointment cards (date stub + dashed perforation) for the client dashboard.
- Type: Bricolage Grotesque (display, times and dates), Figtree (UI text); tabular numerals for times.
