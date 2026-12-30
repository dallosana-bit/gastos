import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { User } from '@gastos/shared';
import { api, API_URL, ApiError, setAuthToken, setUnauthorizedHandler } from './api';
import { storage } from './storage';

const SESSION_KEY = 'session';

type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: User };

type Auth = {
  state: AuthState;
  /** Web: leaves the page for Google and comes back to /sign-in?code=. Android: opens a browser sheet. */
  signInWithGoogle: () => Promise<void>;
  /** Swaps the one-time code Google sign-in ends with for a session. */
  exchangeCode: (code: string) => Promise<void>;
  devSignIn: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside AuthProvider');
  return auth;
}

/** Codes are single-use; on Android the same one can arrive both from the browser sheet and as a deep link. */
const handledCodes = new Set<string>();

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const queryClient = useQueryClient();

  useEffect(() => {
    const forget = () => {
      setAuthToken(null);
      void storage.remove(SESSION_KEY);
      queryClient.clear();
      setState({ status: 'signedOut' });
    };
    setUnauthorizedHandler(forget);

    void (async () => {
      const saved = await storage.get(SESSION_KEY);
      if (!saved) return setState({ status: 'signedOut' });
      setAuthToken(saved);
      try {
        setState({ status: 'signedIn', user: await api<User>('/me') });
      } catch (error) {
        // An expired session is forgotten; if the server is just unreachable, keep it for next time.
        if (error instanceof ApiError && error.status === 401) return;
        setAuthToken(null);
        setState({ status: 'signedOut' });
      }
    })();
  }, [queryClient]);

  const start = async (session: { token: string; user: User }) => {
    await storage.set(SESSION_KEY, session.token);
    setAuthToken(session.token);
    queryClient.clear();
    setState({ status: 'signedIn', user: session.user });
  };

  const exchangeCode: Auth['exchangeCode'] = async (code) => {
    if (handledCodes.has(code)) return;
    handledCodes.add(code);
    await start(await api('/auth/exchange', { method: 'POST', body: { code } }));
  };

  const auth: Auth = {
    state,
    exchangeCode,
    signInWithGoogle: async () => {
      const startUrl = (redirect: string) =>
        `${API_URL}/auth/google/start?redirect=${encodeURIComponent(redirect)}`;
      if (Platform.OS === 'web') {
        window.location.assign(startUrl(`${window.location.origin}/sign-in`));
        return;
      }
      const redirect = Linking.createURL('sign-in');
      const result = await WebBrowser.openAuthSessionAsync(startUrl(redirect), redirect);
      if (result.type !== 'success') return;
      const { code, error } = Linking.parse(result.url).queryParams ?? {};
      if (typeof code === 'string') await exchangeCode(code);
      else if (error) throw new Error('No se pudo iniciar sesión con Google');
    },
    devSignIn: async (name) => {
      await start(await api('/auth/dev-login', { method: 'POST', body: { name } }));
    },
    signOut: async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      setAuthToken(null);
      await storage.remove(SESSION_KEY);
      queryClient.clear();
      setState({ status: 'signedOut' });
    },
  };

  return <AuthContext value={auth}>{children}</AuthContext>;
}
