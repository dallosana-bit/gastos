import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Db } from './client';
import * as schema from './schema';

/**
 * Postgres over the network (Neon in production). Use the pooled connection
 * string: each serverless instance keeps only a few connections of its own.
 */
export function createPostgresDb(databaseUrl: string): Db {
  return drizzle(new Pool({ connectionString: strictSsl(databaseUrl), max: 3 }), { schema });
}

/**
 * Neon's connection string says `sslmode=require`. The `pg` driver treats
 * that as full certificate verification today, but warns on every start that
 * a future version will check less. Asking for `verify-full` by name keeps
 * today's strict behaviour and silences the warning. Connection strings with
 * no sslmode, such as a local Postgres without TLS, are left alone.
 */
export function strictSsl(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  const mode = url.searchParams.get('sslmode');
  if (mode !== 'prefer' && mode !== 'require' && mode !== 'verify-ca') return databaseUrl;
  url.searchParams.set('sslmode', 'verify-full');
  return url.toString();
}
