import cors from 'cors';
import express, { type Express } from 'express';
import { authRoutes } from './auth/routes';
import { currentUser, requireAuth } from './auth/session';
import type { Db } from './db/client';
import type { Env } from './env';
import { errorHandler } from './http';
import { expenseRoutes } from './routes/expenses';
import { groupRoutes } from './routes/groups';
import { inviteRoutes } from './routes/invites';

export function createApp(db: Db, env: Env): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: env.appOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });
  /** Tells the sign-in screen which ways of signing in this API offers. */
  app.get('/config', (_req, res) => {
    res.json({ google: env.google !== null, devLogin: env.devLogin });
  });
  app.use('/auth', authRoutes(db, env));

  // Everything below needs a signed-in user.
  app.use(requireAuth(db));
  app.get('/me', (_req, res) => {
    res.json(currentUser(res));
  });
  app.use(groupRoutes(db));
  app.use(inviteRoutes(db));
  app.use(expenseRoutes(db));

  app.use((_req, res) => {
    res.status(404).json({ error: 'No encontrado' });
  });
  app.use(errorHandler);
  return app;
}
