import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { DEMO_ADMIN_EMAIL, DEMO_CUSTOMER_EMAIL } from "@/db/seed";
import { createSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { ok, readJson, route } from "@/lib/http";

// One-click demo sign-in for portfolio visitors. Only active when DEMO_MODE=true.
export const POST = route(async (req) => {
  if (process.env.DEMO_MODE !== "true") throw new AppError(404, "not_found", "Demo sign-in is turned off.");
  const { role } = await readJson(req, z.object({ role: z.enum(["customer", "admin"]) }));
  const db = await getDb();
  const [user] = await db
    .select({ id: users.id, name: users.name, role: users.role })
    .from(users)
    .where(eq(users.email, role === "admin" ? DEMO_ADMIN_EMAIL : DEMO_CUSTOMER_EMAIL));
  if (!user) throw new AppError(503, "demo_missing", "Demo data is being reset. Try again in a minute.");
  await createSession(db, user.id);
  return ok({ user });
});
