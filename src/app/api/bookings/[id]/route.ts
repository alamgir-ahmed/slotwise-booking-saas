import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appointments } from "@/db/schema";
import { apiUser } from "@/lib/auth";
import { cancelBooking, rescheduleBooking, setAppointmentStatus } from "@/lib/booking";
import { notFound } from "@/lib/errors";
import { ok, readJson, route } from "@/lib/http";
import { updateBookingSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };
const idSchema = z.string().uuid();

export const GET = route<Ctx>(async (_req, ctx) => {
  const user = await apiUser();
  const id = idSchema.safeParse((await ctx.params).id);
  if (!id.success) throw notFound("That appointment");
  const db = await getDb();
  const [row] = await db
    .select()
    .from(appointments)
    .where(user.role === "admin" ? eq(appointments.id, id.data) : and(eq(appointments.id, id.data), eq(appointments.customerId, user.id)));
  if (!row) throw notFound("That appointment");
  return ok({ appointment: row });
});

export const PATCH = route<Ctx>(async (req, ctx) => {
  const user = await apiUser();
  const id = idSchema.safeParse((await ctx.params).id);
  if (!id.success) throw notFound("That appointment");
  const body = await readJson(req, updateBookingSchema);
  const db = await getDb();
  const appointment =
    body.action === "cancel"
      ? await cancelBooking(db, user, id.data, body.reason)
      : body.action === "reschedule"
        ? await rescheduleBooking(db, user, id.data, body.startsAt)
        : await setAppointmentStatus(db, user, id.data, body.status);
  return ok({ appointment });
});
