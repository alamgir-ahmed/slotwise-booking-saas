import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import { authAttempts, sessions, users, type User } from "@/db/schema";
import { AppError, forbidden, unauthorized } from "./errors";
import { newSessionToken, sha256, verifyPassword } from "./password";

export const SESSION_COOKIE = "sw_session";
const SESSION_DAYS = 30;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;

export type SessionUser = Pick<User, "id" | "name" | "email" | "role" | "isDemo">;

export async function createSession(db: Db, userId: string) {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ userId, tokenHash: sha256(token), expiresAt });
  // Opportunistic cleanup of this user's expired sessions.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  }
  jar.delete(SESSION_COOKIE);
}

/** The signed-in user for this request, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const db = await getDb();
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, isDemo: users.isDemo })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0] ?? null;
});

// ----- For route handlers (throw → JSON error) -----
export async function apiUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  return user;
}
export async function apiAdmin(): Promise<SessionUser> {
  const user = await apiUser();
  if (user.role !== "admin") throw forbidden();
  return user;
}

// ----- For server pages (redirect) -----
export async function pageUser(next: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}
export async function pageAdmin(next: string): Promise<SessionUser> {
  const user = await pageUser(next);
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

// ----- Login with brute-force protection -----
export async function checkCredentials(db: Db, email: string, password: string) {
  const since = new Date(Date.now() - LOCKOUT_MINUTES * 60_000);
  const [{ failures }] = await db
    .select({ failures: sql<number>`count(*)::int` })
    .from(authAttempts)
    .where(
      and(
        sql`lower(${authAttempts.email}) = lower(${email})`,
        eq(authAttempts.success, false),
        gt(authAttempts.createdAt, since),
      ),
    );
  if (failures >= MAX_FAILED_LOGINS) {
    throw new AppError(429, "too_many_attempts", `Too many failed sign-in attempts. Try again in ${LOCKOUT_MINUTES} minutes.`);
  }

  const [user] = await db.select().from(users).where(sql`lower(${users.email}) = lower(${email})`).limit(1);
  // Always run a hash comparison so response time doesn't reveal whether the email exists.
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  await db.insert(authAttempts).values({ email, success: Boolean(user && ok) });
  if (!user || !ok) throw new AppError(401, "invalid_credentials", "That email and password don't match an account.");
  return user;
}

const DUMMY_HASH =
  "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
