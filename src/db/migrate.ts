import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

type AnyDb = NeonHttpDatabase<Record<string, unknown>>;

const MIGRATIONS_DIR = path.join(process.cwd(), "src", "db", "migrations");

/** Applies every .sql file in src/db/migrations once, in name order, and records it in _migrations. */
export async function runMigrations(db: AnyDb, log: (msg: string) => void = () => {}) {
  await db.execute(
    sql.raw(`CREATE TABLE IF NOT EXISTS _migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`),
  );
  const applied = await db.execute(sql.raw(`SELECT name FROM _migrations`));
  const done = new Set((applied.rows as { name: string }[]).map((r) => r.name));

  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    const statements = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8")
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const statement of statements) await db.execute(sql.raw(statement));
    await db.execute(sql`INSERT INTO _migrations (name) VALUES (${file})`);
    log(`applied ${file}`);
  }
}
