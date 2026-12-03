import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../src/db/schema";
import { runMigrations } from "../src/db/migrate";
import { databaseUrl } from "../src/db/url";
import { seedDatabase } from "../src/db/seed";

// Usage: DATABASE_URL=postgres://... npm run db:seed   (replaces ALL data with the demo data)
const url = databaseUrl();
if (!url || url.startsWith("pglite:")) {
  console.log("seed: PGlite seeds itself on first start. Delete the .pglite folder to start fresh.");
  process.exit(0);
}
const db = drizzle(neon(url), { schema });
runMigrations(db)
  .then(() => seedDatabase(db, { onlyIfEmpty: process.argv.includes("--if-empty") }))
  .then((r) => console.log("seed:", r))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
