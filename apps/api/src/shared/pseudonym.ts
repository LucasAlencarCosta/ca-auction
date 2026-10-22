import { createHmac } from 'crypto';
import { cfg } from '../config';

/**
 * BR-PRIV-02: a 4-character code, stable within a lot, different across lots, never exposing personal data.
 * The web app renders it as "Bidder 7F3A" / "Licitante 7F3A" (i18n key `auctions:bidderPseudonym`).
 */
export const pseudonymFor = (lotId: string, userId: string): string =>
  createHmac('sha256', cfg().pseudonymSecret).update(`${lotId}:${userId}`).digest('hex').slice(0, 4).toUpperCase();
