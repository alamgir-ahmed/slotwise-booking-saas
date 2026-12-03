import { getDb } from "@/db";
import { apiAdmin } from "@/lib/auth";
import { adminStats } from "@/lib/booking";
import { ok, route } from "@/lib/http";

export const GET = route(async () => {
  await apiAdmin();
  return ok({ stats: await adminStats(await getDb()) });
});
