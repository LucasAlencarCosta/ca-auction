import { useSyncExternalStore } from 'react';

/** Tiny in-memory notification store (session only), used by the header bell. Not tied to a domain. */
export interface AppNotification {
  id: string;
  /** i18n key (default namespace common) and values, translated at render time so the language switch applies. */
  key: string;
  values?: Record<string, unknown>;
  /** Optional in-app link, e.g. `/lots/<id>`. */
  href?: string;
  at: number;
  read: boolean;
}

let items: AppNotification[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const notifications = {
  push(n: Omit<AppNotification, 'id' | 'at' | 'read'>): void {
    items = [{ ...n, id: `${Date.now()}-${items.length}`, at: Date.now(), read: false }, ...items].slice(0, 20);
    emit();
  },
  markAllRead(): void {
    items = items.map((i) => ({ ...i, read: true }));
    emit();
  },
  clear(): void {
    items = [];
    emit();
  },
  get: (): AppNotification[] => items,
};

export function useNotifications(): AppNotification[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    notifications.get,
    notifications.get,
  );
}
