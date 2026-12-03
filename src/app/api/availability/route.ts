import { z } from "zod";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { assertCanExclude, getDayAvailability } from "@/lib/booking";
import { ok, route } from "@/lib/http";
import { dateKeySchema } from "@/lib/validation";

const query = z.object({ serviceId: z.string().uuid(), date: dateKeySchema, exclude: z.string().uuid().optional() });

export const GET = route(async (req) => {
  const q = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const db = await getDb();
  if (q.exclude) await assertCanExclude(db, await getCurrentUser(), q.exclude);
  const { day, settings } = await getDayAvailability(db, {
    serviceId: q.serviceId,
    dateKey: q.date,
    excludeAppointmentId: q.exclude,
    requireActive: !q.exclude,
  });
  return ok({
    date: day.dateKey,
    status: day.status,
    timezone: settings.timezone,
    slots: day.slots.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString(), state: s.state })),
  });
});
