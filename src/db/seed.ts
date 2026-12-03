/**
 * Demo data for the fictional "Tidewater Physio" studio.
 * Used by `npm run db:seed`, by the local PGlite database on first start,
 * and by the daily demo reset (/api/cron/reset-demo).
 */
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { hashPassword } from "../lib/password";
import { computeDaySlots, type Interval } from "../lib/slots";
import { addDays, dateKeyInTz, formatDateTime, zonedInstant } from "../lib/time";

type Db = NeonHttpDatabase<typeof schema>;
const { appointments, businessSettings, notifications, services, users, weeklyHours, timeOff } = schema;

export const DEMO_TIMEZONE = "America/New_York";
export const DEMO_CUSTOMER_EMAIL = "jordan.demo@slotwise.app";
export const DEMO_ADMIN_EMAIL = "maya.demo@slotwise.app";

// Small deterministic PRNG so every reset produces a similar-looking week.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export async function seedDatabase(db: Db, opts: { onlyIfEmpty?: boolean; now?: Date } = {}) {
  if (opts.onlyIfEmpty) {
    const existing = await db.select({ id: businessSettings.id }).from(businessSettings).limit(1);
    if (existing.length > 0) return { skipped: true };
  }
  const now = opts.now ?? new Date();
  const tz = DEMO_TIMEZONE;

  await db.execute(
    sql.raw(`TRUNCATE notifications, appointments, time_off, weekly_hours, services, sessions, auth_attempts, users, business_settings RESTART IDENTITY CASCADE`),
  );

  await db.insert(businessSettings).values({
    id: 1,
    name: "Tidewater Physio",
    timezone: tz,
    slotStepMinutes: 15,
    minNoticeMinutes: 120,
    maxDaysAhead: 60,
    maxActiveBookings: 5,
  });

  const svc = await db
    .insert(services)
    .values([
      { name: "Initial assessment", description: "A full movement and pain assessment with a written plan you take home.", durationMinutes: 60, bufferMinutes: 15, priceCents: 12000, color: "harbor", sortOrder: 1 },
      { name: "Follow-up treatment", description: "Hands-on treatment and exercise progressions for returning clients.", durationMinutes: 45, bufferMinutes: 15, priceCents: 9500, color: "fern", sortOrder: 2 },
      { name: "Sports massage", description: "Focused soft-tissue work for training recovery or a tight spot.", durationMinutes: 30, bufferMinutes: 10, priceCents: 6500, color: "marigold", sortOrder: 3 },
      { name: "Deep tissue massage", description: "A longer session for the whole back chain or both legs.", durationMinutes: 60, bufferMinutes: 10, priceCents: 11000, color: "coral", sortOrder: 4 },
      { name: "Video check-in", description: "A short call to review exercises and adjust your plan.", durationMinutes: 20, bufferMinutes: 0, priceCents: 4500, color: "plum", sortOrder: 5 },
    ])
    .returning();

  // Mon–Fri 9:00–12:30 and 13:30–18:00, Sat 10:00–14:00, closed Sunday.
  const hours: { weekday: number; startMinute: number; endMinute: number }[] = [];
  for (let wd = 1; wd <= 5; wd++) {
    hours.push({ weekday: wd, startMinute: 9 * 60, endMinute: 12 * 60 + 30 });
    hours.push({ weekday: wd, startMinute: 13 * 60 + 30, endMinute: 18 * 60 });
  }
  hours.push({ weekday: 6, startMinute: 10 * 60, endMinute: 14 * 60 });
  await db.insert(weeklyHours).values(hours);

  const randomHash = async () => hashPassword(randomBytes(24).toString("base64url"));
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  const people = await db
    .insert(users)
    .values([
      { name: "Maya Okafor", email: DEMO_ADMIN_EMAIL, role: "admin", isDemo: true, passwordHash: adminPassword ? await hashPassword(adminPassword) : await randomHash() },
      { name: "Jordan Lee", email: DEMO_CUSTOMER_EMAIL, role: "customer", isDemo: true, phone: "(718) 555-0142", passwordHash: await randomHash() },
      ...["Priya Raman", "Sam Whitfield", "Lucía Ortega", "Ben Adeyemi", "Hannah Cho", "Theo Marchetti", "Grace Mulligan"].map((name, i) => ({
        name,
        email: `${name.toLowerCase().split(" ")[0].normalize("NFD").replace(/[^a-z]/g, "")}.${i + 1}@example.com`,
        role: "customer" as const,
        isDemo: true,
        passwordHash: "disabled", // seeded people can't sign in
      })),
    ])
    .returning();
  const admin = people[0];
  const jordan = people[1];
  const others = people.slice(2);

  // Fill the calendar from 21 days ago to 21 days ahead using the real slot engine,
  // so seeded appointments obey the same hours, buffers and overlap rules as real ones.
  const rand = rng(20261204);
  const today = dateKeyInTz(now, tz);
  const busy: Interval[] = [];
  const rows: (typeof appointments.$inferInsert)[] = [];
  const jordanPlan = new Map<number, { svc: number; status: schema.AppointmentStatus }>([
    [-12, { svc: 0, status: "completed" }],
    [-5, { svc: 1, status: "completed" }],
    [-2, { svc: 2, status: "cancelled" }],
    [2, { svc: 1, status: "confirmed" }],
    [9, { svc: 2, status: "confirmed" }],
  ]);

  for (let offset = -21; offset <= 21; offset++) {
    const dateKey = addDays(today, offset);
    const planned = jordanPlan.get(offset);
    const target = Math.floor(2 + rand() * 4) + (planned ? 1 : 0);
    for (let n = 0; n < target; n++) {
      const isJordan = planned && n === 0;
      const serviceIdx = isJordan ? planned.svc : Math.floor(rand() * svc.length);
      const service = svc[serviceIdx];
      const day = computeDaySlots({
        dateKey,
        timezone: tz,
        hours,
        durationMinutes: service.durationMinutes,
        bufferMinutes: service.bufferMinutes,
        stepMinutes: 15,
        minNoticeMinutes: offset > 0 ? 0 : -100_000, // allow past days for history
        maxDaysAhead: 400,
        now: zonedInstant(addDays(today, -30), 0, tz),
        busy,
      });
      // Keep the next few hours free so the demo always has bookable times today.
      const open = day.slots.filter((s) => s.state === "open" && (offset !== 0 || s.start.getTime() > now.getTime() + 6 * 3_600_000 || s.start < now));
      if (open.length === 0) continue;
      const pick = open[Math.floor(rand() * open.length)];
      const blockedUntil = new Date(pick.end.getTime() + service.bufferMinutes * 60_000);
      busy.push({ start: pick.start, end: blockedUntil });

      const isPast = pick.start.getTime() < now.getTime();
      let status: schema.AppointmentStatus = "confirmed";
      if (isJordan) status = planned.status;
      else if (isPast) {
        const r = rand();
        status = r < 0.82 ? "completed" : r < 0.9 ? "no_show" : "cancelled";
      } else if (rand() < 0.08) status = "cancelled";
      if (status === "cancelled") busy.pop(); // cancelled visits free their time again

      const customer = isJordan ? jordan : others[Math.floor(rand() * others.length)];
      rows.push({
        customerId: customer.id,
        serviceId: service.id,
        startsAt: pick.start,
        endsAt: pick.end,
        blockedUntil,
        status,
        notes: isJordan && status === "confirmed" ? "Left knee still sore after long runs." : "",
        cancelReason: status === "cancelled" ? (isJordan ? "Work trip came up." : "Feeling unwell.") : null,
        cancelledBy: status === "cancelled" ? "customer" : null,
        createdAt: new Date(Math.min(now.getTime() - 3_600_000, pick.start.getTime() - (3 + Math.floor(rand() * 10)) * 86_400_000)),
      });
    }
  }
  const inserted = await db.insert(appointments).values(rows).returning();

  // A day of time off a little over two weeks out, so the calendar shows a blocked day.
  const offDay = addDays(today, 16);
  const offStart = zonedInstant(offDay, 0, tz);
  const conflicts = inserted.some((a) => a.status !== "cancelled" && a.startsAt >= offStart && a.startsAt < zonedInstant(addDays(offDay, 1), 0, tz));
  if (!conflicts) await db.insert(timeOff).values({ startsAt: offStart, endsAt: zonedInstant(offDay, 24 * 60, tz), reason: "Staff training day" });

  const jordanUpcoming = inserted.filter((a) => a.customerId === jordan.id && a.status === "confirmed").sort((a, b) => +a.startsAt - +b.startsAt);
  const notes: (typeof notifications.$inferInsert)[] = [];
  for (const a of jordanUpcoming) {
    const s = svc.find((x) => x.id === a.serviceId)!;
    notes.push({ userId: jordan.id, kind: "booking_confirmed", title: "Booking confirmed", body: `${s.name} on ${formatDateTime(a.startsAt, tz)}.`, appointmentId: a.id, createdAt: a.createdAt });
  }
  const recent = inserted.filter((a) => a.startsAt > now && a.status === "confirmed").slice(0, 3);
  for (const a of recent) {
    const s = svc.find((x) => x.id === a.serviceId)!;
    const c = people.find((p) => p.id === a.customerId)!;
    notes.push({ userId: admin.id, kind: "admin_new_booking", title: "New booking", body: `${c.name} booked ${s.name} on ${formatDateTime(a.startsAt, tz)}.`, appointmentId: a.id, createdAt: a.createdAt });
  }
  if (notes.length) await db.insert(notifications).values(notes);

  return { skipped: false, services: svc.length, appointments: inserted.length };
}
