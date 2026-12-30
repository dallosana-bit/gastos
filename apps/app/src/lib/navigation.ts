import { router, type Href } from 'expo-router';

/**
 * Leaves a screen after finishing something on it. A page opened directly
 * (a reload or a pasted link in the browser) has nothing to go back to, so
 * it goes to `fallback` instead.
 */
export function goBackOr(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
