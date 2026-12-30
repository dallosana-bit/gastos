import { createApp } from './create-app';
import { createDb } from './db/client';
import { loadEnv } from './env';

// Local entry point (pnpm dev). Reads apps/api/.env when present. The deployed API starts from vercel.ts instead.
try {
  process.loadEnvFile();
} catch {
  // No .env file: defaults give a local database and the development sign-in.
}

const env = loadEnv();
const db = await createDb(env.databaseUrl);
createApp(db, env).listen(env.port, () => {
  console.log(`API on http://localhost:${env.port}`);
  console.log(env.databaseUrl ? 'Database: DATABASE_URL' : 'Database: local file (apps/api/.data)');
  if (env.devLogin) console.log('Development sign-in is ON (local database only)');
  if (!env.google) console.log('Google sign-in is OFF (set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET)');
});
