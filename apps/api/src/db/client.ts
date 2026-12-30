import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const migrationsFolder = resolve(apiRoot, 'drizzle');

/**
 * The database for local development and tests. With DATABASE_URL set it is
 * Postgres over the network; otherwise PGlite: real Postgres running inside
 * this process, saved to apps/api/.data, so no database server or account is
 * needed. The deployed API never comes through here (see src/vercel.ts).
 */
export async function createDb(databaseUrl: string | null): Promise<Db> {
  if (databaseUrl) {
    const { createPostgresDb } = await import('./postgres');
    return createPostgresDb(databaseUrl);
  }
  const dataDir = resolve(apiRoot, '.data/pglite');
  mkdirSync(dataDir, { recursive: true });
  return createLocalDb(dataDir);
}

/** PGlite with all migrations applied. With no directory the data lives in memory, which is what the tests use. */
export async function createLocalDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const db = drizzle(new PGlite(dataDir), { schema });
  await migrate(db, { migrationsFolder });
  return db;
}
