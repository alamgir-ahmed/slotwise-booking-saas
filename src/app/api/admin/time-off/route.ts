import { asc, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { timeOff } from "@/db/schema";
import { apiAdmin } from "@/lib/auth";
import { findConflictsForRange, getSettings } from "@/lib/booking";
import { AppError } from "@/lib/errors";
import { ok, readJson, route } from "@/lib/http";
import { addDays, hhmmToMinutes, zonedInstant } from "@/lib/time";
import { timeOffSchema } from "@/lib/validation";

export const GET = route(async () => {
  await apiAdmin();
  const db = await getDb();
  return ok({ timeOff: await db.select().from(timeOff).where(gte(timeOff.endsAt, new Date())).orderBy(asc(timeOff.startsAt)) });
});

export const POST = route(async (req) => {
  await apiAdmin();
  const input = await readJson(req, timeOffSchema);
  const db = await getDb();
  const { timezone } = await getSettings(db);
  const startsAt = input.allDay ? zonedInstant(input.date, 0, timezone) : zonedInstant(input.date, hhmmToMinutes(input.start!)!, timezone);
  const endsAt = input.allDay ? zonedInstant(addDays(input.date, 1), 0, timezone) : zonedInstant(input.date, hhmmToMinutes(input.end!)!, timezone);
  if (endsAt.getTime() <= Date.now()) throw new AppError(422, "in_past", "Time off must end in the future.", { fields: { date: "Choose a future date." } });
  const conflicts = await findConflictsForRange(db, startsAt, endsAt);
  if (conflicts.length) {
    throw new AppError(
      409,
      "has_bookings",
      `${conflicts.length} appointment${conflicts.length === 1 ? " is" : "s are"} booked in that time. Move or cancel ${conflicts.length === 1 ? "it" : "them"} first.`,
    );
  }
  const [row] = await db.insert(timeOff).values({ startsAt, endsAt, reason: input.reason }).returning();
  return ok({ timeOff: row }, 201);
});
