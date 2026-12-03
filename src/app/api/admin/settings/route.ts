import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { businessSettings } from "@/db/schema";
import { apiAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/booking";
import { ok, readJson, route } from "@/lib/http";
import { settingsSchema } from "@/lib/validation";

export const GET = route(async () => {
  await apiAdmin();
  return ok({ settings: await getSettings(await getDb()) });
});

export const PUT = route(async (req) => {
  await apiAdmin();
  const input = await readJson(req, settingsSchema);
  const db = await getDb();
  const [settings] = await db.update(businessSettings).set({ ...input, updatedAt: new Date() }).where(eq(businessSettings.id, 1)).returning();
  return ok({ settings });
});
