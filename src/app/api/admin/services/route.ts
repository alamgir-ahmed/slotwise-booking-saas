import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { services } from "@/db/schema";
import { apiAdmin } from "@/lib/auth";
import { listServices } from "@/lib/booking";
import { ok, readJson, route } from "@/lib/http";
import { serviceSchema } from "@/lib/validation";

export const GET = route(async () => {
  await apiAdmin();
  const db = await getDb();
  return ok({ services: await listServices(db, { includeInactive: true }) });
});

export const POST = route(async (req) => {
  await apiAdmin();
  const input = await readJson(req, serviceSchema);
  const db = await getDb();
  const [{ next }] = await db.select({ next: sql<number>`coalesce(max(${services.sortOrder}), 0)::int + 1` }).from(services);
  const [service] = await db.insert(services).values({ ...input, sortOrder: next }).returning();
  return ok({ service }, 201);
});
