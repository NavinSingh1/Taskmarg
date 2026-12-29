'use client';
import { useSyncExternalStore } from 'react';

/** A hook that follows one media query. The server always answers false. */
const media = (query: string) => {
  const subscribe = (notify: () => void) => { const m = matchMedia(query); m.addEventListener('change', notify); return () => m.removeEventListener('change', notify); };
  return () => useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
};
/** Phones, at the same width where the stylesheet changes. */
export const useSmallScreen = media('(max-width: 799.98px)');
/** Too narrow for the conversation list and a conversation side by side. */
export const useOnePane = media('(max-width: 1099.98px)');
export const useCalm = media('(prefers-reduced-motion:reduce)');

const never = () => () => {};
/** False while the server draws the page, true in the browser. For parts that depend on the person's own clock. */
export const useInBrowser = () => useSyncExternalStore(never, () => true, () => false);

