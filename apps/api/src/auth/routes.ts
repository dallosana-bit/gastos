import { and, eq, gt } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db/client';
import { authCodes, sessions, users } from '../db/schema';
import type { Env } from '../env';
import { HttpError } from '../http';
import {
  finishSignIn,
  isAllowedRedirect,
  openPending,
  readCookie,
  sealPending,
  startSignIn,
  STATE_COOKIE,
} from './google';
import { createSession, hashToken, randomToken, requireAuth } from './session';
import { upsertUser } from './users';

const CODE_TTL_MS = 60_000;
const PENDING_TTL_MS = 10 * 60_000;

const publicUser = (u: { id: string; name: string; email: string; avatarUrl: string | null }) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  avatarUrl: u.avatarUrl,
});

/**
 * Sign-in works the same on web and Android:
 *   1. the app opens  GET /auth/google/start?redirect=<where the app listens>
 *   2. Google sends the person back to /auth/google/callback
 *   3. we redirect to the app with a one-time ?code=...
 *   4. the app swaps it at POST /auth/exchange for a session token
 * The token never appears in an address bar or browser history.
 */
export function authRoutes(db: Db, env: Env): Router {
  const router = Router();
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.isProduction,
    path: '/auth',
  };

  router.get('/google/start', (req, res) => {
    if (!env.google) throw new HttpError(503, 'El inicio de sesión con Google no está configurado');
    const redirect = typeof req.query.redirect === 'string' ? req.query.redirect : '';
    if (!isAllowedRedirect(env, redirect)) throw new HttpError(400, 'Dirección de retorno no permitida');
    const { url, pending } = startSignIn(env, redirect);
    res.cookie(STATE_COOKIE, sealPending(env.authSecret, pending), {
      ...cookieOptions,
      maxAge: PENDING_TTL_MS,
    });
    res.redirect(url);
  });

  router.get('/google/callback', async (req, res) => {
    const pending = openPending(env.authSecret, readCookie(req.headers.cookie, STATE_COOKIE));
    res.clearCookie(STATE_COOKIE, cookieOptions);
    const { code, state } = req.query;
    if (!pending || typeof state !== 'string' || state !== pending.state) {
      throw new HttpError(400, 'El inicio de sesión expiró. Inténtalo de nuevo.');
    }
    const back = new URL(pending.redirect);
    if (typeof code !== 'string') {
      back.searchParams.set('error', 'cancelled');
      res.redirect(back.toString());
      return;
    }
    try {
      const profile = await finishSignIn(env, code, pending.codeVerifier);
      const user = await upsertUser(db, profile);
      const oneTimeCode = randomToken();
      await db.insert(authCodes).values({
        codeHash: hashToken(oneTimeCode),
        userId: user.id,
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      });
      back.searchParams.set('code', oneTimeCode);
    } catch (error) {
      console.error('Google sign-in failed', error);
      back.searchParams.set('error', 'failed');
    }
    res.redirect(back.toString());
  });

  router.post('/exchange', async (req, res) => {
    const { code } = z.object({ code: z.string().min(1) }).parse(req.body);
    // Deleting and reading in one statement makes the code single-use even under a race.
    const [used] = await db
      .delete(authCodes)
      .where(and(eq(authCodes.codeHash, hashToken(code)), gt(authCodes.expiresAt, new Date())))
      .returning();
    if (!used) throw new HttpError(400, 'El código de inicio de sesión no es válido');
    const [user] = await db.select().from(users).where(eq(users.id, used.userId));
    if (!user) throw new HttpError(400, 'El código de inicio de sesión no es válido');
    res.json({ token: await createSession(db, user.id), user: publicUser(user) });
  });

  // Development only: sign in by name against the local file database. See Env.devLogin.
  router.post('/dev-login', async (req, res) => {
    if (!env.devLogin) throw new HttpError(404, 'No encontrado');
    const { name } = z.object({ name: z.string().trim().min(1).max(60) }).parse(req.body);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '') || 'user';
    const user = await upsertUser(db, {
      googleSub: null,
      email: `${slug}@dev.local`,
      name,
      avatarUrl: null,
    });
    res.json({ token: await createSession(db, user.id), user: publicUser(user) });
  });

  router.post('/logout', requireAuth(db), async (_req, res) => {
    await db.delete(sessions).where(eq(sessions.tokenHash, res.locals.tokenHash as string));
    res.status(204).end();
  });

  return router;
}
