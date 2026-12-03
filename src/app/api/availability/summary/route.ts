import { z } from "zod";
import { getDb } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { assertCanExclude, getRangeSummary } from "@/lib/booking";
import { ok, route } from "@/lib/http";
import { dateKeySchema } from "@/lib/validation";

const query = z.object({
  serviceId: z.string().uuid(),
  from: dateKeySchema,
  days: z.coerce.number().int().min(1).max(31).default(14),
  exclude: z.string().uuid().optional(),
});

export const GET = route(async (req) => {
  const q = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const db = await getDb();
  if (q.exclude) await assertCanExclude(db, await getCurrentUser(), q.exclude);
  return ok({ days: await getRangeSummary(db, { serviceId: q.serviceId, from: q.from, days: q.days, excludeAppointmentId: q.exclude }) });
});
