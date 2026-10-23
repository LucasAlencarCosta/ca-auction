import { useCallback, useSyncExternalStore } from 'react';

/** Reactive `matchMedia`. Returns `false` where matchMedia is unavailable (SSR, jsdom). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = typeof window !== 'undefined' ? window.matchMedia?.(query) : undefined;
      media?.addEventListener?.('change', onChange);
      return () => media?.removeEventListener?.('change', onChange);
    },
    [query],
  );
  const getSnapshot = () => (typeof window !== 'undefined' ? (window.matchMedia?.(query).matches ?? false) : false);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
