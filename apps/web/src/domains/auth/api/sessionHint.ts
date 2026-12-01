import type { PublicUser } from '@leiloes/shared';

export const SESSION_HINT_KEY = 'session-hint';

/** Last signed-in user, kept so the header and menus can render before GET /auth/me answers. */
export function readSessionHint(): PublicUser | null {
  try {
    const raw = localStorage.getItem(SESSION_HINT_KEY);
    return raw ? (JSON.parse(raw) as PublicUser) : null;
  } catch {
    return null;
  }
}

export function writeSessionHint(user: PublicUser): void {
  try {
    localStorage.setItem(SESSION_HINT_KEY, JSON.stringify(user));
  } catch {
    // storage unavailable: the hint is only an optimization
  }
}

export function clearSessionHint(): void {
  try {
    localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // ignore
  }
}
