import "server-only";
import { and, asc, desc, eq, gte, ilike, lt, ne, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  appointments,
  businessSettings,
  services,
  timeOff,
  users,
  weeklyHours,
  type AppointmentStatus,
  type BusinessSettings,
  type Service,
} from "@/db/schema";
import { AppError, notFound, pgErrorCode, PG_EXCLUSION_VIOLATION } from "./errors";
import { notifyAdmins, notifyUser } from "./notify";
import { computeDaySlots, isOpenSlot, type DaySlots, type Interval } from "./slots";
import { addDays, dateKeyInTz, formatDateTime, zonedInstant, type DateKey } from "./time";
import type { SessionUser } from "./auth";

const MINUTE = 60_000;

export async function getSettings(db: Db): Promise<BusinessSettings> {
  const [row] = await db.select().from(businessSettings).where(eq(businessSettings.id, 1));
  if (!row) throw new AppError(500, "not_configured", "The business has not been set up yet.");
  return row;
}

export async function listServices(db: Db, opts: { includeInactive?: boolean } = {}): Promise<Service[]> {
  return db
    .select()
    .from(services)
    .where(opts.includeInactive ? undefined : eq(services.isActive, true))
    .orderBy(asc(services.sortOrder), asc(services.createdAt));
}

async function getService(db: Db, id: string, requireActive: boolean) {
  const [svc] = await db.select().from(services).where(eq(services.id, id));
  if (!svc || (requireActive && !svc.isActive)) throw notFound("That service");
  return svc;
}

/** Busy ranges for one local day: active appointments (incl. buffer) and time off. */
async function busyRanges(db: Db, dateKey: DateKey, tz: string, excludeAppointmentId?: string): Promise<Interval[]> {
  // Pad by a day either side so ranges that cross midnight are included.
  const from = zonedInstant(addDays(dateKey, -1), 0, tz);
  const to = zonedInstant(addDays(dateKey, 2), 0, tz);
  const appts = await db
    .select({ start: appointments.startsAt, end: appointments.blockedUntil })
    .from(appointments)
    .where(
      and(
        ne(appointments.status, "cancelled"),
        lt(appointments.startsAt, to),
        gte(appointments.blockedUntil, from),
        excludeAppointmentId ? ne(appointments.id, excludeAppointmentId) : undefined,
      ),
    );
  const off = await db
    .select({ start: timeOff.startsAt, end: timeOff.endsAt })
    .from(timeOff)
    .where(and(lt(timeOff.startsAt, to), gte(timeOff.endsAt, from)));
  return [...appts, ...off];
}

export async function getDayAvailability(
  db: Db,
  args: { serviceId: string; dateKey: DateKey; excludeAppointmentId?: string; now?: Date; requireActive?: boolean },
): Promise<{ day: DaySlots; service: Service; settings: BusinessSettings }> {
  const settings = await getSettings(db);
  const service = await getService(db, args.serviceId, args.requireActive ?? true);
  const hours = await db.select().from(weeklyHours);
  const busy = await busyRanges(db, args.dateKey, settings.timezone, args.excludeAppointmentId);
  const day = computeDaySlots({
    dateKey: args.dateKey,
    timezone: settings.timezone,
    hours,
    durationMinutes: service.durationMinutes,
    bufferMinutes: service.bufferMinutes,
    stepMinutes: settings.slotStepMinutes,
    minNoticeMinutes: settings.minNoticeMinutes,
    maxDaysAhead: settings.maxDaysAhead,
    now: args.now ?? new Date(),
    busy,
  });
  return { day, service, settings };
}

/** Number of open slots per day over a range — powers the date strip ("4 open"). */
export async function getRangeSummary(db: Db, args: { serviceId: string; from: DateKey; days: number; excludeAppointmentId?: string }) {
  const settings = await getSettings(db);
  const service = await getService(db, args.serviceId, !args.excludeAppointmentId);
  const hours = await db.select().from(weeklyHours);
  const tz = settings.timezone;
  const start = zonedInstant(addDays(args.from, -1), 0, tz);
  const end = zonedInstant(addDays(args.from, args.days + 1), 0, tz);
  const appts = await db
    .select({ start: appointments.startsAt, end: appointments.blockedUntil })
    .from(appointments)
    .where(
      and(
        ne(appointments.status, "cancelled"),
        lt(appointments.startsAt, end),
        gte(appointments.blockedUntil, start),
        args.excludeAppointmentId ? ne(appointments.id, args.excludeAppointmentId) : undefined,
      ),
    );
  const off = await db
    .select({ start: timeOff.startsAt, end: timeOff.endsAt })
    .from(timeOff)
    .where(and(lt(timeOff.startsAt, end), gte(timeOff.endsAt, start)));
  const busy = [...appts, ...off];
  const now = new Date();
  const out: { date: DateKey; status: DaySlots["status"]; open: number }[] = [];
  for (let i = 0; i < args.days; i++) {
    const dateKey = addDays(args.from, i);
    const day = computeDaySlots({
      dateKey,
      timezone: tz,
      hours,
      durationMinutes: service.durationMinutes,
      bufferMinutes: service.bufferMinutes,
      stepMinutes: settings.slotStepMinutes,
      minNoticeMinutes: settings.minNoticeMinutes,
      maxDaysAhead: settings.maxDaysAhead,
      now,
      busy,
    });
    out.push({ date: dateKey, status: day.status, open: day.slots.filter((s) => s.state === "open").length });
  }
  return out;
}

const slotTakenError = () =>
  new AppError(409, "slot_taken", "That time was just booked by someone else. Choose another time.");

// ---------------------------------------------------------------- create

export async function createBooking(
  db: Db,
  actor: SessionUser,
  input: { serviceId: string; startsAt: string; notes: string },
) {
  const startsAt = new Date(input.startsAt);
  const settings = await getSettings(db);
  const dateKey = dateKeyInTz(startsAt, settings.timezone);
  const { day, service } = await getDayAvailability(db, { serviceId: input.serviceId, dateKey });

  if (actor.role === "customer") {
    const [{ active }] = await db
      .select({ active: sql<number>`count(*)::int` })
      .from(appointments)
      .where(
        and(eq(appointments.customerId, actor.id), eq(appointments.status, "confirmed"), gte(appointments.startsAt, new Date())),
      );
    if (active >= settings.maxActiveBookings) {
      throw new AppError(
        409,
        "booking_limit",
        `You already have ${active} upcoming appointments, the most allowed at once. Cancel one to book another.`,
      );
    }
  }

  if (!isOpenSlot(day, startsAt)) {
    const slot = day.slots.find((s) => s.start.getTime() === startsAt.getTime());
    if (slot?.state === "taken") throw slotTakenError();
    throw new AppError(422, "slot_unavailable", "That time isn't available to book. Choose one of the open times.");
  }

  const endsAt = new Date(startsAt.getTime() + service.durationMinutes * MINUTE);
  const blockedUntil = new Date(endsAt.getTime() + service.bufferMinutes * MINUTE);
  let created;
  try {
    [created] = await db
      .insert(appointments)
      .values({ customerId: actor.id, serviceId: service.id, startsAt, endsAt, blockedUntil, notes: input.notes })
      .returning();
  } catch (err) {
    // Two people pressed "Book" for the same time at once: the database constraint lets only one through.
    if (pgErrorCode(err) === PG_EXCLUSION_VIOLATION) throw slotTakenError();
    throw err;
  }

  const when = formatDateTime(startsAt, settings.timezone);
  await notifyUser(db, actor.id, {
    kind: "booking_confirmed",
    title: "Booking confirmed",
    body: `${service.name} on ${when}.`,
    appointmentId: created.id,
  });
  await notifyAdmins(db, {
    kind: "admin_new_booking",
    title: "New booking",
    body: `${actor.name} booked ${service.name} on ${when}.`,
    appointmentId: created.id,
  });
  return created;
}

// ---------------------------------------------------------------- update

async function loadForUpdate(db: Db, actor: SessionUser, id: string) {
  const [row] = await db
    .select({ appt: appointments, service: services, customerName: users.name })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(users, eq(users.id, appointments.customerId))
    .where(eq(appointments.id, id));
  // Customers can only see their own; a 404 avoids revealing other people's appointment ids.
  if (!row || (actor.role !== "admin" && row.appt.customerId !== actor.id)) throw notFound("That appointment");
  return row;
}

function assertCustomerCanChange(actor: SessionUser, startsAt: Date, settings: BusinessSettings, verb: string) {
  if (actor.role === "admin") return;
  if (startsAt.getTime() - Date.now() < settings.minNoticeMinutes * MINUTE) {
    const hours = Math.round((settings.minNoticeMinutes / 60) * 10) / 10;
    throw new AppError(
      422,
      "too_late",
      `Appointments can only be ${verb} online up to ${hours} hour${hours === 1 ? "" : "s"} before they start. Contact the studio instead.`,
    );
  }
}

export async function cancelBooking(db: Db, actor: SessionUser, id: string, reason: string) {
  const settings = await getSettings(db);
  const { appt, service } = await loadForUpdate(db, actor, id);
  if (appt.status !== "confirmed") throw new AppError(409, "not_active", "Only upcoming confirmed appointments can be cancelled.");
  assertCustomerCanChange(actor, appt.startsAt, settings, "cancelled");

  const by = actor.role === "admin" ? "admin" : "customer";
  const [updated] = await db
    .update(appointments)
    .set({ status: "cancelled", cancelReason: reason || null, cancelledBy: by, updatedAt: new Date() })
    .where(and(eq(appointments.id, id), eq(appointments.status, "confirmed")))
    .returning();
  if (!updated) throw new AppError(409, "not_active", "This appointment was already changed. Refresh to see its latest state.");

  const when = formatDateTime(appt.startsAt, settings.timezone);
  if (by === "admin") {
    await notifyUser(db, appt.customerId, {
      kind: "booking_cancelled",
      title: "Appointment cancelled by the studio",
      body: `${service.name} on ${when} was cancelled.${reason ? ` Reason: ${reason}` : ""}`,
      appointmentId: id,
    });
  } else {
    await notifyUser(db, actor.id, { kind: "booking_cancelled", title: "Appointment cancelled", body: `${service.name} on ${when}.`, appointmentId: id });
    await notifyAdmins(db, {
      kind: "admin_cancelled",
      title: "Booking cancelled",
      body: `${actor.name} cancelled ${service.name} on ${when}.${reason ? ` Reason: ${reason}` : ""}`,
      appointmentId: id,
    });
  }
  return updated;
}

export async function rescheduleBooking(db: Db, actor: SessionUser, id: string, newStartIso: string) {
  const settings = await getSettings(db);
  const { appt, service, customerName } = await loadForUpdate(db, actor, id);
  if (appt.status !== "confirmed") throw new AppError(409, "not_active", "Only upcoming confirmed appointments can be rescheduled.");
  assertCustomerCanChange(actor, appt.startsAt, settings, "rescheduled");

  const startsAt = new Date(newStartIso);
  if (startsAt.getTime() === appt.startsAt.getTime()) throw new AppError(422, "same_time", "Choose a different time.");
  const dateKey = dateKeyInTz(startsAt, settings.timezone);
  // The appointment's own current time is ignored, so a small shift into its own range is allowed.
  const { day } = await getDayAvailability(db, { serviceId: service.id, dateKey, excludeAppointmentId: id, requireActive: false });
  if (!isOpenSlot(day, startsAt)) {
    const slot = day.slots.find((s) => s.start.getTime() === startsAt.getTime());
    if (slot?.state === "taken") throw slotTakenError();
    throw new AppError(422, "slot_unavailable", "That time isn't available. Choose one of the open times.");
  }

  const endsAt = new Date(startsAt.getTime() + service.durationMinutes * MINUTE);
  const blockedUntil = new Date(endsAt.getTime() + service.bufferMinutes * MINUTE);
  let updated;
  try {
    [updated] = await db
      .update(appointments)
      .set({ startsAt, endsAt, blockedUntil, updatedAt: new Date() })
      .where(and(eq(appointments.id, id), eq(appointments.status, "confirmed")))
      .returning();
  } catch (err) {
    if (pgErrorCode(err) === PG_EXCLUSION_VIOLATION) throw slotTakenError();
    throw err;
  }
  if (!updated) throw new AppError(409, "not_active", "This appointment was already changed. Refresh to see its latest state.");

  const from = formatDateTime(appt.startsAt, settings.timezone);
  const to = formatDateTime(startsAt, settings.timezone);
  if (actor.role === "admin") {
    await notifyUser(db, appt.customerId, {
      kind: "booking_rescheduled",
      title: "Appointment moved by the studio",
      body: `${service.name} moved from ${from} to ${to}.`,
      appointmentId: id,
    });
  } else {
    await notifyUser(db, actor.id, { kind: "booking_rescheduled", title: "Appointment rescheduled", body: `${service.name} is now on ${to}.`, appointmentId: id });
    await notifyAdmins(db, {
      kind: "admin_rescheduled",
      title: "Booking rescheduled",
      body: `${customerName} moved ${service.name} from ${from} to ${to}.`,
      appointmentId: id,
    });
  }
  return updated;
}

export async function setAppointmentStatus(db: Db, actor: SessionUser, id: string, status: Exclude<AppointmentStatus, "cancelled">) {
  if (actor.role !== "admin") throw new AppError(403, "forbidden", "Only the studio can change an appointment's status.");
  const { appt, service } = await loadForUpdate(db, actor, id);
  if (appt.status === "cancelled") throw new AppError(409, "cancelled", "Cancelled appointments can't change status.");
  if (status !== "confirmed" && appt.startsAt.getTime() > Date.now()) {
    throw new AppError(422, "not_started", "Mark an appointment completed or no-show only after it has started.");
  }
  const [updated] = await db.update(appointments).set({ status, updatedAt: new Date() }).where(eq(appointments.id, id)).returning();
  if (status !== appt.status && status !== "confirmed") {
    const settings = await getSettings(db);
    await notifyUser(db, appt.customerId, {
      kind: "booking_status",
      title: status === "completed" ? "Visit marked completed" : "Marked as missed",
      body: `${service.name} on ${formatDateTime(appt.startsAt, settings.timezone)}.`,
      appointmentId: id,
    });
  }
  return updated;
}

// ---------------------------------------------------------------- queries

const apptColumns = {
  id: appointments.id,
  startsAt: appointments.startsAt,
  endsAt: appointments.endsAt,
  status: appointments.status,
  notes: appointments.notes,
  cancelReason: appointments.cancelReason,
  cancelledBy: appointments.cancelledBy,
  createdAt: appointments.createdAt,
  serviceId: services.id,
  serviceName: services.name,
  serviceColor: services.color,
  durationMinutes: services.durationMinutes,
  priceCents: services.priceCents,
  customerId: users.id,
  customerName: users.name,
  customerEmail: users.email,
  customerPhone: users.phone,
};

export type AppointmentView = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  status: AppointmentStatus;
  notes: string;
  cancelReason: string | null;
  cancelledBy: "customer" | "admin" | null;
  createdAt: Date;
  serviceId: string;
  serviceName: string;
  serviceColor: string;
  durationMinutes: number;
  priceCents: number;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
};

function baseQuery(db: Db) {
  return db
    .select(apptColumns)
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .innerJoin(users, eq(users.id, appointments.customerId));
}

export async function listCustomerAppointments(db: Db, customerId: string): Promise<AppointmentView[]> {
  return baseQuery(db).where(eq(appointments.customerId, customerId)).orderBy(asc(appointments.startsAt));
}

export async function listAppointmentsBetween(db: Db, from: Date, to: Date): Promise<AppointmentView[]> {
  return baseQuery(db)
    .where(and(gte(appointments.startsAt, from), lt(appointments.startsAt, to)))
    .orderBy(asc(appointments.startsAt));
}

export type AdminFilter = { scope: "upcoming" | "past" | "all"; status?: AppointmentStatus | "any"; q?: string; page: number };
export const PAGE_SIZE = 20;

export async function adminListAppointments(db: Db, f: AdminFilter) {
  const now = new Date();
  const where = and(
    f.scope === "upcoming" ? gte(appointments.startsAt, now) : f.scope === "past" ? lt(appointments.startsAt, now) : undefined,
    f.status && f.status !== "any" ? eq(appointments.status, f.status) : undefined,
    f.q ? or(ilike(users.name, `%${f.q}%`), ilike(users.email, `%${f.q}%`), ilike(services.name, `%${f.q}%`)) : undefined,
  );
  const rows = await baseQuery(db)
    .where(where)
    .orderBy(f.scope === "upcoming" ? asc(appointments.startsAt) : desc(appointments.startsAt))
    .limit(PAGE_SIZE + 1)
    .offset((f.page - 1) * PAGE_SIZE);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

export async function adminStats(db: Db) {
  const settings = await getSettings(db);
  const tz = settings.timezone;
  const today = dateKeyInTz(new Date(), tz);
  const dayStart = zonedInstant(today, 0, tz);
  const dayEnd = zonedInstant(addDays(today, 1), 0, tz);
  const weekEnd = zonedInstant(addDays(today, 7), 0, tz);
  const monthAgo = new Date(Date.now() - 30 * 86_400_000);

  const [counts] = await db
    .select({
      today: sql<number>`count(*) filter (where ${appointments.status} <> 'cancelled' and ${appointments.startsAt} >= ${dayStart} and ${appointments.startsAt} < ${dayEnd})::int`,
      next7: sql<number>`count(*) filter (where ${appointments.status} = 'confirmed' and ${appointments.startsAt} >= ${dayStart} and ${appointments.startsAt} < ${weekEnd})::int`,
      cancelled30: sql<number>`count(*) filter (where ${appointments.status} = 'cancelled' and ${appointments.updatedAt} >= ${monthAgo})::int`,
      booked30: sql<number>`count(*) filter (where ${appointments.createdAt} >= ${monthAgo})::int`,
      revenue7: sql<number>`coalesce(sum(${services.priceCents}) filter (where ${appointments.status} = 'confirmed' and ${appointments.startsAt} >= ${dayStart} and ${appointments.startsAt} < ${weekEnd}), 0)::int`,
    })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId));
  const [{ customers }] = await db.select({ customers: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "customer"));
  return { ...counts, customers, todayKey: today, dayStart, dayEnd };
}

export async function findConflictsForRange(db: Db, start: Date, end: Date) {
  return db
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(ne(appointments.status, "cancelled"), lt(appointments.startsAt, end), sql`${appointments.blockedUntil} > ${start}`));
}

/** "exclude" (used while rescheduling) is only honoured for the appointment's owner or an admin. */
export async function assertCanExclude(db: Db, user: SessionUser | null, appointmentId: string) {
  const [appt] = await db.select({ customerId: appointments.customerId }).from(appointments).where(eq(appointments.id, appointmentId));
  if (!user || !appt || (user.role !== "admin" && appt.customerId !== user.id)) throw notFound("That appointment");
}
