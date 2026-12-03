import { useSyncExternalStore } from 'react';

/** True while the media query matches, e.g. useMediaQuery('(max-width: 639px)'). False where matchMedia is missing. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false
  );
}

/** Phones: below Tailwind's `sm` breakpoint. */
export const PHONE_QUERY = '(max-width: 639px)';
