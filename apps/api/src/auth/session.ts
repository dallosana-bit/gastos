import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { RequestHandler, Response } from 'express';
import type { User } from '@gastos/shared';
import type { Db } from '../db/client';
import { sessions, users } from '../db/schema';
import { HttpError } from '../http';

const SESSION_DAYS = 60;

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Creates a session and returns the token the client keeps. Only its hash is stored. */
export async function createSession(db: Db, userId: string): Promise<string> {
  const token = randomToken();
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000),
  });
  return token;
}

function bearerToken(header: string | undefined): string | null {
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() || null : null;
}

/** Rejects the request unless it carries a valid session token; the user is then available through currentUser(). */
export function requireAuth(db: Db): RequestHandler {
  return async (req, res, next) => {
    const token = bearerToken(req.headers.authorization);
    if (!token) throw new HttpError(401, 'Inicia sesión para continuar');
    const tokenHash = hashToken(token);
    const [user] = await db
      .select({ id: users.id, name: users.name, email: users.email, avatarUrl: users.avatarUrl })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())));
    if (!user) throw new HttpError(401, 'La sesión expiró');
    res.locals.user = user;
    res.locals.tokenHash = tokenHash;
    next();
  };
}

export const currentUser = (res: Response): User => res.locals.user as User;
