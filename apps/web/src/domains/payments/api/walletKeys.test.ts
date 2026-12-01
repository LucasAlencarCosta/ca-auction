import { describe, expect, it } from 'vitest';
import { WALLET_ENTRIES_KEY, WALLET_QUERY_KEY, walletEntriesKey, walletKey } from './walletKeys';

describe('wallet query keys', () => {
  it('scopes the wallet key by user and falls back to `anonymous`', () => {
    expect(walletKey('u1')).toEqual([...WALLET_QUERY_KEY, 'u1']);
    expect(walletKey(undefined)).toEqual([...WALLET_QUERY_KEY, 'anonymous']);
  });

  it('builds ledger keys under the wallet prefix, with and without a page', () => {
    expect(walletEntriesKey('u1')).toEqual([...WALLET_ENTRIES_KEY, 'u1']);
    expect(walletEntriesKey('u1', 3)).toEqual([...WALLET_ENTRIES_KEY, 'u1', 3]);
    expect(walletEntriesKey(undefined, 1)).toEqual([...WALLET_ENTRIES_KEY, 'anonymous', 1]);
  });

  it('keeps the ledger prefix matching every page (used by invalidateQueries)', () => {
    expect(walletEntriesKey('u1', 2).slice(0, walletEntriesKey('u1').length)).toEqual(walletEntriesKey('u1'));
  });
});
