import { afterEach, describe, expect, it } from 'vitest';
import type { PublicUser } from '@leiloes/shared';
import { clearSessionHint, readSessionHint, SESSION_HINT_KEY, writeSessionHint } from './sessionHint';

const user: PublicUser = { id: 'u1', displayName: 'Ada', role: 'bidder', permissions: ['wallet.view'] };

describe('sessionHint', () => {
  afterEach(() => localStorage.clear());

  it('round-trips the last signed-in user', () => {
    writeSessionHint(user);
    expect(readSessionHint()).toEqual(user);
  });

  it('returns null when nothing (or garbage) is stored', () => {
    expect(readSessionHint()).toBeNull();
    localStorage.setItem(SESSION_HINT_KEY, '{nope');
    expect(readSessionHint()).toBeNull();
  });

  it('clears the hint', () => {
    writeSessionHint(user);
    clearSessionHint();
    expect(readSessionHint()).toBeNull();
  });
});
