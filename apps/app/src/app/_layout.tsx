import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { AuthProvider, useAuth } from '@/lib/auth';
import { Loading, useTheme } from '@/ui';

/**
 * Keeps the home screen underneath any page opened directly from a link, so
 * the header always has a back arrow that leads somewhere.
 */
export const unstable_settings = { anchor: 'index' };

/**
 * Root of the app: every screen renders inside this. It sets up data
 * fetching and sign-in, then declares the screens and which of them need
 * a signed-in user.
 */
export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } }),
  );

  // Browsers refetch when the tab regains focus on their own; on Android we
  // tell the query library when the app comes back to the foreground.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (status) => {
      focusManager.setFocused(status === 'active');
    });
    return () => subscription.remove();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <StatusBar style="auto" />
        <Screens />
      </AuthProvider>
    </QueryClientProvider>
  );
}

function Screens() {
  const { state } = useAuth();
  const theme = useTheme();

  // Wait until we know whether there is a session, so reloading a page deep
  // in the app does not bounce through the sign-in screen.
  if (state.status === 'loading') return <Loading />;
  const signedIn = state.status === 'signedIn';

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: theme.background },
      }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="index" options={{ title: 'Gastos' }} />
        <Stack.Screen name="groups/new" options={{ title: 'Nuevo grupo' }} />
        <Stack.Screen name="groups/[id]/index" options={{ title: '' }} />
        <Stack.Screen name="groups/[id]/expense" options={{ title: 'Gasto' }} />
        <Stack.Screen name="groups/[id]/settle" options={{ title: 'Saldar cuentas' }} />
        <Stack.Screen name="groups/[id]/settings" options={{ title: 'Ajustes del grupo' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Invite links open for anyone; the screen itself asks you to sign in first. */}
      <Stack.Screen name="join/[token]" options={{ title: 'Invitación' }} />
    </Stack>
  );
}
