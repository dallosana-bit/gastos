import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

/** Where an invite token waits while the person signs in. */
export const PENDING_INVITE_KEY = 'pendingInvite';

/**
 * The link to send to a friend. It points at the web app, which works for
 * everyone; on Android without a web address configured it falls back to a
 * link that opens the installed app.
 */
export function inviteLink(token: string): string {
  const webUrl =
    process.env.EXPO_PUBLIC_WEB_URL ?? (Platform.OS === 'web' ? window.location.origin : null);
  return webUrl ? `${webUrl.replace(/\/$/, '')}/join/${token}` : Linking.createURL(`/join/${token}`);
}
