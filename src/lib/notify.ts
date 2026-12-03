import "server-only";
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { notifications, users } from "@/db/schema";

export type NotificationKind =
  | "booking_confirmed"
  | "booking_cancelled"
  | "booking_rescheduled"
  | "booking_status"
  | "admin_new_booking"
  | "admin_cancelled"
  | "admin_rescheduled"
  | "admin_new_client";

interface Payload {
  kind: NotificationKind;
  title: string;
  body: string;
  appointmentId?: string | null;
}

export async function notifyUser(db: Db, userId: string, p: Payload) {
  await db.insert(notifications).values({ userId, ...p, appointmentId: p.appointmentId ?? null });
}

export async function notifyAdmins(db: Db, p: Payload) {
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  if (admins.length === 0) return;
  await db.insert(notifications).values(admins.map((a) => ({ userId: a.id, ...p, appointmentId: p.appointmentId ?? null })));
}
