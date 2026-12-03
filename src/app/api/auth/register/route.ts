import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { AppError, pgErrorCode, PG_UNIQUE_VIOLATION } from "@/lib/errors";
import { ok, readJson, route } from "@/lib/http";
import { notifyAdmins } from "@/lib/notify";
import { hashPassword } from "@/lib/password";
import { registerSchema } from "@/lib/validation";

export const POST = route(async (req) => {
  const input = await readJson(req, registerSchema);
  const db = await getDb();
  const taken = await db.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${input.email}`).limit(1);
  if (taken.length) throw emailTaken();
  let user;
  try {
    [user] = await db
      .insert(users)
      .values({ name: input.name, email: input.email, phone: input.phone || null, passwordHash: await hashPassword(input.password) })
      .returning({ id: users.id, name: users.name, email: users.email, role: users.role });
  } catch (err) {
    if (pgErrorCode(err) === PG_UNIQUE_VIOLATION) throw emailTaken();
    throw err;
  }
  await createSession(db, user.id);
  await notifyAdmins(db, { kind: "admin_new_client", title: "New client account", body: `${user.name} created an account.` });
  return ok({ user }, 201);
});

const emailTaken = () =>
  new AppError(409, "email_taken", "An account with this email already exists. Sign in instead.", {
    fields: { email: "This email already has an account." },
  });
