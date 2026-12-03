import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { timeOff } from "@/db/schema";
import { apiAdmin } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { ok, route } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route<Ctx>(async (_req, ctx) => {
  await apiAdmin();
  const id = z.string().uuid().safeParse((await ctx.params).id);
  if (!id.success) throw notFound("That time off");
  const db = await getDb();
  const deleted = await db.delete(timeOff).where(eq(timeOff.id, id.data)).returning({ id: timeOff.id });
  if (!deleted.length) throw notFound("That time off");
  return ok({ ok: true });
});
