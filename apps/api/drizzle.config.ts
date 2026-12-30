import { defineConfig } from 'drizzle-kit';
import { strictSsl } from './src/db/postgres';

// Migrations want a direct connection; Neon also provides a pooled one for the running API.
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: url ? strictSsl(url) : '' },
});
