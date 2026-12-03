import { z } from "zod";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { notifications } from "@/db/schema";
import { apiUser } from "@/lib/auth";
import { ok, readJson, route } from "@/lib/http";

export const GET = route(async () => {
  const user = await apiUser();
  const db = await getDb();
  const items = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(30);
  const [{ unread }] = await db
    .select({ unread: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
  return ok({ unread, items });
});

const body = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.string().uuid()).min(1).max(50) })]);

export const PATCH = route(async (req) => {
  const user = await apiUser();
  const input = await readJson(req, body);
  const db = await getDb();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt), "ids" in input ? inArray(notifications.id, input.ids) : undefined));
  return ok({ ok: true });
});
