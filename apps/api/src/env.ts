export type Env = {
  port: number;
  databaseUrl: string | null;
  apiUrl: string;
  appOrigins: string[];
  /** Deep-link scheme of the Android app; must match "scheme" in apps/app/app.json. */
  appScheme: string;
  google: { clientId: string; clientSecret: string } | null;
  authSecret: string;
  isProduction: boolean;
  /**
   * Sign in by typing a name, with no Google involved. Only ever on for the
   * local file database, so it cannot be reached on a deployed API.
   */
  devLogin: boolean;
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const isProduction = source.NODE_ENV === 'production';
  const databaseUrl = source.DATABASE_URL?.trim() || null;
  const authSecret = source.AUTH_SECRET?.trim() || '';
  if (isProduction && authSecret.length < 32) {
    throw new Error('AUTH_SECRET must be set to at least 32 characters in production');
  }
  if (isProduction && !databaseUrl) {
    throw new Error('DATABASE_URL must be set in production');
  }
  const clientId = source.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = source.GOOGLE_CLIENT_SECRET?.trim();

  return {
    port: Number(source.PORT ?? 3001),
    databaseUrl,
    apiUrl: (source.API_URL?.trim() || 'http://localhost:3001').replace(/\/$/, ''),
    appOrigins: (source.APP_ORIGINS ?? 'http://localhost:8081')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean),
    appScheme: 'gastos',
    google: clientId && clientSecret ? { clientId, clientSecret } : null,
    authSecret: authSecret || 'local-development-secret-not-for-production',
    isProduction,
    devLogin: !isProduction && !databaseUrl,
  };
}
