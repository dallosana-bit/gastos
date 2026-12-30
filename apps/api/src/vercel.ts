import express from 'express';
import { createApp } from './create-app';
import { createPostgresDb } from './db/postgres';
import { loadEnv } from './env';

/**
 * The deployed API. Vercel runs an Express app as a single function, but it
 * compiles TypeScript file by file without bundling, which cannot follow
 * imports into the shared workspace package. So `pnpm build` (build.mjs)
 * bundles this file into apps/api/index.mjs, and that is what Vercel runs.
 * Local development starts from dev.ts instead.
 *
 * Do not name a file `app.ts`, `index.ts` or `server.ts` in src/: Vercel looks
 * for those names and would run it instead of the bundle.
 */
const env = loadEnv();
if (!env.databaseUrl) throw new Error('DATABASE_URL must be set');

const app = express();
app.use(createApp(createPostgresDb(env.databaseUrl), env));

export default app;
