import type { TFunction } from 'i18next';
import { ERRORS } from '@leiloes/shared';

/** Anything carrying an error code and optional interpolation data (ApiClientError fits). */
export interface TranslatableError {
  code?: string;
  data?: Record<string, unknown>;
}

const KNOWN = new Set<string>([...Object.keys(ERRORS), 'NETWORK_UNAVAILABLE']);

/** i18n key for an error code; unknown codes fall back to INTERNAL_ERROR. */
export function errorKey(code: string | undefined): string {
  return `common:errors.${code && KNOWN.has(code) ? code : 'INTERNAL_ERROR'}`;
}

/** Translates an API/client error by code, interpolating `error.data` (e.g. {{minNextBidCents, money}}). */
export function translateError(t: TFunction, error: TranslatableError | null | undefined): string {
  return String(t(errorKey(error?.code), { ...(error?.data ?? {}) }));
}
