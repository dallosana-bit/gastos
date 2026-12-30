import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { Env } from '../env';
import { randomToken } from './session';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export const STATE_COOKIE = 'gastos_oauth';

/** What we remember between sending the person to Google and Google sending them back. */
export type PendingSignIn = { state: string; codeVerifier: string; redirect: string };

const callbackUrl = (env: Env) => `${env.apiUrl}/auth/google/callback`;

/** Only the web app's own addresses and the Android app's deep link may receive a sign-in. */
export function isAllowedRedirect(env: Env, redirect: string): boolean {
  let url: URL;
  try {
    url = new URL(redirect);
  } catch {
    return false;
  }
  if (url.protocol === `${env.appScheme}:`) return true;
  return env.appOrigins.includes(url.origin);
}

export function startSignIn(env: Env, redirect: string): { url: string; pending: PendingSignIn } {
  if (!env.google) throw new Error('Google sign-in is not configured');
  const pending = { state: randomToken(16), codeVerifier: randomToken(32), redirect };
  const url = new URL(AUTHORIZE_URL);
  url.search = new URLSearchParams({
    client_id: env.google.clientId,
    redirect_uri: callbackUrl(env),
    response_type: 'code',
    scope: 'openid email profile',
    state: pending.state,
    code_challenge: createHash('sha256').update(pending.codeVerifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return { url: url.toString(), pending };
}

/** Swaps Google's code for the person's verified profile. Throws when anything does not check out. */
export async function finishSignIn(env: Env, code: string, codeVerifier: string) {
  if (!env.google) throw new Error('Google sign-in is not configured');
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.google.clientId,
      client_secret: env.google.clientSecret,
      redirect_uri: callbackUrl(env),
      grant_type: 'authorization_code',
      code_verifier: codeVerifier,
    }),
  });
  if (!response.ok) throw new Error(`Google token exchange failed with ${response.status}`);
  const { id_token: idToken } = (await response.json()) as { id_token?: string };
  if (!idToken) throw new Error('Google did not return an id token');

  const { payload } = await jwtVerify(idToken, googleKeys, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: env.google.clientId,
  });
  if (!payload.sub || typeof payload.email !== 'string' || payload.email_verified !== true) {
    throw new Error('Google account has no verified email');
  }
  return {
    googleSub: payload.sub,
    email: payload.email,
    name: typeof payload.name === 'string' && payload.name ? payload.name : payload.email,
    avatarUrl: typeof payload.picture === 'string' ? payload.picture : null,
  };
}

const sign = (secret: string, value: string) =>
  createHmac('sha256', secret).update(value).digest('base64url');

/** Packs the pending sign-in into a signed cookie value, so it cannot be forged or edited. */
export function sealPending(secret: string, pending: PendingSignIn): string {
  const body = Buffer.from(JSON.stringify(pending)).toString('base64url');
  return `${body}.${sign(secret, body)}`;
}

export function openPending(secret: string, sealed: string | undefined): PendingSignIn | null {
  const [body, signature] = sealed?.split('.') ?? [];
  if (!body || !signature) return null;
  const expected = Buffer.from(sign(secret, body));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString()) as PendingSignIn;
  } catch {
    return null;
  }
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}
