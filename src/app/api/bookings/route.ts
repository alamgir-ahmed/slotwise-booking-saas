import { getDb } from "@/db";
import { apiUser } from "@/lib/auth";
import { createBooking, listCustomerAppointments } from "@/lib/booking";
import { AppError } from "@/lib/errors";
import { ok, readJson, route } from "@/lib/http";
import { createBookingSchema } from "@/lib/validation";

export const GET = route(async () => {
  const user = await apiUser();
  const db = await getDb();
  return ok({ appointments: await listCustomerAppointments(db, user.id) });
});

export const POST = route(async (req) => {
  const user = await apiUser();
  if (user.role !== "customer") throw new AppError(403, "customers_only", "Bookings are made from a client account.");
  const input = await readJson(req, createBookingSchema);
  const db = await getDb();
  const appointment = await createBooking(db, user, input);
  return ok({ appointment }, 201);
});
