import { randomBytes } from 'crypto';

// Crockford-like base32 without ambiguous characters (no 0/O/1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 31 symbols
export const RECEIPT_CODE_LENGTH = 12;

/**
 * BR-SETTLE-06: unguessable receipt code (12 symbols from a CSPRNG, ~59 bits).
 * Rejection sampling avoids modulo bias.
 */
export function generateReceiptCode(length = RECEIPT_CODE_LENGTH): string {
  const limit = 256 - (256 % ALPHABET.length);
  let out = '';
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte >= limit) continue;
      out += ALPHABET[byte % ALPHABET.length];
      if (out.length === length) break;
    }
  }
  return out;
}
