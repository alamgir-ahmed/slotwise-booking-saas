import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { runMigrations } from "./migrate";
import { seedDatabase } from "./seed";
import { databaseUrl } from "./url";

export type Db = NeonHttpDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __slotwiseDb?: Promise<Db> };

/**
 * Returns the database client.
 * - Production / Neon: DATABASE_URL is a postgres:// URL; queries go over HTTPS (Neon serverless driver).
 * - Local development and tests: DATABASE_URL=pglite:<dir> runs a real Postgres (PGlite, WebAssembly)
 *   inside the Node process, so no database install is needed. It is migrated and seeded on first use.
 */
export function getDb(): Promise<Db> {
  if (!globalForDb.__slotwiseDb) {
    globalForDb.__slotwiseDb = createDb().catch((err) => {
      globalForDb.__slotwiseDb = undefined;
      throw err;
    });
  }
  return globalForDb.__slotwiseDb;
}

async function createDb(): Promise<Db> {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");

  if (url.startsWith("pglite:")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle: drizzlePglite } = await import("drizzle-orm/pglite");
    const dir = url.slice("pglite:".length);
    const client = dir === "memory" ? new PGlite() : new PGlite(dir);
    // Same query-builder API as the Neon driver; the cast keeps one Db type across the app.
    const db = drizzlePglite(client, { schema }) as unknown as Db;
    await runMigrations(db);
    await seedDatabase(db, { onlyIfEmpty: true });
    return db;
  }

  return drizzleNeon(neon(url), { schema });
}
