import * as SecureStore from 'expo-secure-store';

/**
 * Small key-value store for the session token and similar.
 * This file is the Android version (encrypted by the system keystore);
 * storage.web.ts is picked automatically when building for the browser.
 */
export const storage = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
