import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Db } from './client';
import * as schema from './schema';

/**
 * Postgres over the network (Neon in production). Use the pooled connection
 * string: each serverless instance keeps only a few connections of its own.
 */
export function createPostgresDb(databaseUrl: string): Db {
  return drizzle(new Pool({ connectionString: databaseUrl, max: 3 }), { schema });
}
