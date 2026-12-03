import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { weeklyHours } from "@/db/schema";
import { apiAdmin } from "@/lib/auth";
import { ok, readJson, route } from "@/lib/http";
import { hhmmToMinutes } from "@/lib/time";
import { weeklyHoursSchema } from "@/lib/validation";

export const GET = route(async () => {
  await apiAdmin();
  const db = await getDb();
  return ok({ hours: await db.select().from(weeklyHours).orderBy(asc(weeklyHours.weekday), asc(weeklyHours.startMinute)) });
});

// Replaces the whole weekly schedule. Existing appointments are kept even if they now fall outside hours.
export const PUT = route(async (req) => {
  await apiAdmin();
  const { days } = await readJson(req, weeklyHoursSchema);
  const rows = days.flatMap((d) =>
    d.intervals.map((iv) => ({ weekday: d.weekday, startMinute: hhmmToMinutes(iv.start)!, endMinute: hhmmToMinutes(iv.end)! })),
  );
  const db = await getDb();
  await db.delete(weeklyHours);
  if (rows.length) await db.insert(weeklyHours).values(rows);
  return ok({ hours: rows });
});
