import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { seedDatabase } from "@/db/seed";
import { AppError } from "@/lib/errors";
import { ok, route } from "@/lib/http";

export const maxDuration = 60;

// Called once a day by Vercel Cron (see vercel.json) with "Authorization: Bearer <CRON_SECRET>".
export const GET = route(async (req) => {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const valid = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!valid || process.env.DEMO_MODE !== "true") throw new AppError(401, "unauthorized", "Not allowed.");
  const result = await seedDatabase(await getDb());
  return ok({ reset: true, ...result });
});
