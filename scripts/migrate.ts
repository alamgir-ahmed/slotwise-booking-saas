import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { runMigrations } from "../src/db/migrate";
import { databaseUrl } from "../src/db/url";

const url = databaseUrl();
if (!url || url.startsWith("pglite:")) {
  console.log("migrate: DATABASE_URL is not a Postgres URL; skipping (PGlite migrates itself on first use).");
  process.exit(0);
}
runMigrations(drizzle(neon(url)), (m) => console.log("migrate:", m))
  .then(() => console.log("migrate: up to date"))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
