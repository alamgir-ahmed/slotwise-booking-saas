# Case study — Slotwise, a full-stack appointment booking SaaS

> Self-initiated portfolio project by Alamgir Ahmed. Tidewater Physio, its staff and its clients are fictional. No client commissioned this work, and there are no real users or business results to report.

## 1. Project title
**Slotwise** — appointment booking that never double-books.

## 2. Overview
Slotwise is a complete web application for appointment-based businesses: clients book, reschedule and cancel online; the studio manages services, opening hours, time off, booking rules and a shared calendar. The live demo is configured for a fictional physiotherapy studio in New York.

The project's purpose is to show genuine full-stack skills — database design, an API, authentication, roles, server-side business rules and concurrency safety — not just a front-end.

## 3. Business type and audience
Small appointment businesses (clinics, studios, salons). Three audiences: **clients** (see real availability, self-serve changes), **front desk / owner** (one trustworthy calendar, control of hours and services), **practitioners** (cleanup time between sessions, a clear day).

## 4. Research
See [01-research-and-requirements.md](01-research-and-requirements.md). Key takeaways: self-service rescheduling and cancelling is the most-requested capability; show availability before the first click; protect cleanup buffers; enforce notice windows; confirm every change.

## 5. Problem
Phone-tag booking wastes staff time, and calendars kept in sync by hand drift. The hardest technical requirement: **two clients must never be able to book the same time**, even if their requests arrive simultaneously.

## 6. Design strategy
- One visual rule carries the identity: **hatching = unavailable** (taken times, full days, closed hours, time off, and the logo mark).
- Marigold is reserved for "your pick"; harbour teal is the brand; a cool grey canvas keeps it clinical but warm.
- Ticket-stub appointment cards for clients; a time-grid week calendar for the studio.
- Bricolage Grotesque for display and times (tabular figures), Figtree for UI text; both self-hosted.

## 7. The product
| Clients | Studio admin |
|---|---|
| Register, sign in, sign out | Overview: today, coming up, key numbers |
| Week strip with open-slot counts, time picker | Week calendar with hours, breaks, time off |
| Book with notes | Appointment details, move, cancel, mark completed / no-show |
| Reschedule (own time marked "Current"), cancel with reason | Appointments list: tabs, search, status filter, paging |
| Upcoming + history dashboard | Services: add, edit, hide; length, buffer, price, colour |
| In-app notifications | Hours with breaks, time off, booking rules, notifications |

## 8. Key engineering decisions
1. **Double-booking prevention in the database.** `appointments` has `EXCLUDE USING gist (tstzrange(starts_at, blocked_until, '[)') WITH &&) WHERE (status <> 'cancelled')`. `blocked_until` = end + service buffer. The app checks availability first for a friendly UX, and the constraint guarantees correctness under races (Postgres error 23P01 → HTTP 409 "just taken").
2. **Pure slot engine** (`src/lib/slots.ts`) computing slots from weekly hours, buffers, step, notice and horizon in the business time zone, unit-tested including a DST change.
3. **Same Postgres everywhere.** Neon over HTTPS in production (serverless-friendly), PGlite (Postgres compiled to WebAssembly) locally and in tests — no database install, and the exclusion constraint behaves identically.
4. **Own auth instead of a library**, kept small and auditable: scrypt hashes, random session tokens stored hashed, http-only cookies, lockout after 5 failures, Origin check on writes, role guards on every route.
5. **Daily demo reset** via Vercel Cron so a public demo with an open admin account stays tidy.

## 9. Technologies
Next.js 16 (App Router, route handlers, proxy), React 19, TypeScript, Tailwind CSS 4, PostgreSQL (Neon), Drizzle ORM, Zod, Vitest, Playwright, axe-core, Vercel.

## 10. Testing results (4 December 2026)
| Check | Result |
|---|---|
| Unit tests (slot engine, time zones) | 11 / 11 |
| API integration tests | 17 / 17 |
| Browser checks (journeys, page basics, axe, overflow) | 104 / 104 |
| 12 simultaneous bookings for one slot | 1 accepted, 11 × 409 |
| axe-core on 16 pages/dialogs | 0 violations |
| Overflow at 375 / 768 / 1024 / 1440 px | none |

Issues found by testing and fixed: reschedule strip treated the client's own day as full; admin "today" tile showed a date (field-name collision); private pages streamed a 200 before redirecting (now a real 307 via proxy); migration splitter tripped on a comment; contrast and accessible-name issues flagged by axe; a fully coloured card border.

**Live checks (4 December 2026, production on Vercel + Neon):** home page loads live availability from Neon; demo client books, reschedules (current time marked) and cancels; a second booking for the same time via the API returns 409 `slot_taken`; the client gets 403 from an admin API and anonymous requests get 401; all three notifications appear; demo admin sees the client's cancellation; six admin pages load with one H1 and no horizontal overflow at 718 px; signed-out `/admin` redirects to sign-in; security headers, robots.txt and sitemap.xml present; the cron endpoint refuses requests without the secret (401).

Not tested: Safari/Firefox, screen readers with real users, load beyond the concurrency test.

## 11. Live demo and code
- Live: https://slotwise-booking-saas.vercel.app
- Code: https://github.com/alamgir-ahmed/slotwise-booking-saas

## 12. Limitations and next steps
Single calendar; in-app notifications only; no payments; demo data resets daily; on the free tier the first request after a quiet period can take several seconds while the database wakes. Next: email reminders, staff calendars, deposits, calendar sync, audit history.
