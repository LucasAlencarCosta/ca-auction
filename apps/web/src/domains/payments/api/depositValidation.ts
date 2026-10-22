import { RULES } from '@leiloes/shared';
import type { FieldError } from '@/shared/ui';

/**
 * Client-side deposit validation (BR-WALLET-02): an amount greater than zero, with up to two decimal places,
 * not above RULES.MAX_DEPOSIT_CENTS. Returns an i18n key (rendered by <FormField>) or null when valid.
 *
 * @param raw   what the user typed (to tell "empty" apart from "not a number")
 * @param cents what the money field parsed it to (null when empty, negative, malformed or with more than 2 decimals)
 */
export function validateDepositAmount(raw: string, cents: number | null): FieldError | null {
  if (cents === null) return raw.trim() === '' ? 'validation.required' : 'errors.DEPOSIT_INVALID_AMOUNT';
  if (cents <= 0) return 'validation.positive';
  if (cents > RULES.MAX_DEPOSIT_CENTS) return { key: 'payments:deposit.errors.tooLarge', values: { max: RULES.MAX_DEPOSIT_CENTS } };
  return null;
}
