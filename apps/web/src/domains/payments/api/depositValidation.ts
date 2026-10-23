import { RULES, type Locale } from '@leiloes/shared';
import { parseMoneyInput } from '@/shared/lib/money';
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

const WELL_FORMED_AMOUNT = /^(\d+|\d{1,3}([.,]\d{3})+)([.,]\d{1,2})?$/;

/**
 * Parses the deposit text into cents, or null when empty, negative, malformed or with more than 2 decimals (BR-WALLET-02).
 * The shared money parser reads "10,005" as ten thousand and five (a thousands group); in pt-BR, where the comma is the
 * decimal separator, that is a THREE-decimal amount and must be refused (UC04), so the active language's separator wins.
 */
export function parseDepositText(text: string, locale: Locale): number | null {
  // "1.2.3.4" or "1,2,3" are not amounts: groups of exactly three digits, then at most two decimals (the shared parser is lenient)
  if (!WELL_FORMED_AMOUNT.test(text.replace(/\s|R\$/g, ''))) return null;
  const decimalSeparator = locale === 'pt-BR' ? ',' : '.';
  const at = text.lastIndexOf(decimalSeparator);
  if (at !== -1 && text.length - at - 1 > 2) return null;
  return parseMoneyInput(text);
}
