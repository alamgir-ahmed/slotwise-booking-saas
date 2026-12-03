/**
 * The Postgres connection string. DATABASE_URL is preferred; POSTGRES_URL and STORAGE_URL are
 * accepted because the Vercel ↔ Neon integration can name the variable with a prefix.
 */
export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL || undefined;
}
