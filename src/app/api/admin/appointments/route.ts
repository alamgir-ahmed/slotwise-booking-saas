import { z } from "zod";
import { getDb } from "@/db";
import { APPOINTMENT_STATUSES } from "@/db/schema";
import { apiAdmin } from "@/lib/auth";
import { adminListAppointments, listAppointmentsBetween } from "@/lib/booking";
import { ok, route } from "@/lib/http";

const query = z.object({
  scope: z.enum(["upcoming", "past", "all"]).default("upcoming"),
  status: z.enum([...APPOINTMENT_STATUSES, "any"]).default("any"),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const GET = route(async (req) => {
  await apiAdmin();
  const q = query.parse(Object.fromEntries(req.nextUrl.searchParams));
  const db = await getDb();
  if (q.from && q.to) return ok({ appointments: await listAppointmentsBetween(db, new Date(q.from), new Date(q.to)) });
  const { rows, hasMore } = await adminListAppointments(db, { scope: q.scope, status: q.status, q: q.q, page: q.page });
  return ok({ appointments: rows, hasMore, page: q.page });
});
