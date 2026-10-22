import type { WalletEntryType } from '@leiloes/shared';
import type { ChipTone } from '@/shared/ui';

/** How a ledger movement is shown: `+` credits (green), `-` debits (red), `0` reservations that do not change the total. */
export function entrySign(type: WalletEntryType): 1 | -1 | 0 {
  switch (type) {
    case 'DEPOSIT':
    case 'RELEASE':
    case 'SETTLEMENT_CREDIT':
      return 1;
    case 'SETTLEMENT_DEBIT':
      return -1;
    case 'COMMIT':
      return 0;
  }
}

export const ENTRY_TONE: Record<WalletEntryType, ChipTone> = {
  DEPOSIT: 'ok',
  COMMIT: 'warn',
  RELEASE: 'ok',
  SETTLEMENT_DEBIT: 'dark',
  SETTLEMENT_CREDIT: 'ok',
};
