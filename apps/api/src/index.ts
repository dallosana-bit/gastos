import express from 'express';
import { createApp } from './create-app';
import { createPostgresDb } from './db/postgres';
import { loadEnv } from './env';

/**
 * Entry point on Vercel, which looks for a file with this name that exports
 * an Express app and runs it as a single function. Local development starts
 * from dev.ts instead.
 *
 * Do not name another file in src/ `app.ts` or `server.ts`: Vercel checks
 * those names too and would pick the wrong one.
 */
const env = loadEnv();
if (!env.databaseUrl) throw new Error('DATABASE_URL must be set');

const app = express();
app.use(createApp(createPostgresDb(env.databaseUrl), env));

export default app;
