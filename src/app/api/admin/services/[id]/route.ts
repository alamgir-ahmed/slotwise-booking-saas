import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { services } from "@/db/schema";
import { apiAdmin } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { ok, readJson, route } from "@/lib/http";
import { serviceSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

// Services are never hard-deleted: past appointments keep pointing at them. Hide one with isActive=false.
export const PATCH = route<Ctx>(async (req, ctx) => {
  await apiAdmin();
  const id = z.string().uuid().safeParse((await ctx.params).id);
  if (!id.success) throw notFound("That service");
  const input = await readJson(req, serviceSchema.partial());
  const db = await getDb();
  const [service] = await db.update(services).set(input).where(eq(services.id, id.data)).returning();
  if (!service) throw notFound("That service");
  return ok({ service });
});
