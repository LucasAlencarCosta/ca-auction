import { Injectable } from '@nestjs/common';
import { cfg } from '../../../config';
import { CLOUDFLARE_INTERNAL_ERROR_CODES } from '../domain/turnstile.rules';

export const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const SITEVERIFY_TIMEOUT_MS = 4000;

export interface SiteverifyResult {
  success: boolean;
  errorCodes: string[];
}

/** Thrown when Cloudflare cannot give a trustworthy answer (network, timeout, 5xx, unreadable body, internal-error). */
export class SiteverifyUnavailableError extends Error {}

/** Cloudflare Turnstile `siteverify` adapter (global fetch, form-urlencoded, ~4 s timeout). */
@Injectable()
export class CloudflareTurnstileClient {
  /** Never caches: tokens are single use (BR-SEC-04). Any doubt about Cloudflare's answer throws SiteverifyUnavailableError. */
  async siteverify(token: string, ip?: string): Promise<SiteverifyResult> {
    const body = new URLSearchParams({ secret: cfg().turnstile.secretKey, response: token });
    if (ip) body.set('remoteip', ip);
    let data: { success?: unknown; 'error-codes'?: unknown };
    try {
      const res = await fetch(SITEVERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(SITEVERIFY_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`siteverify HTTP ${res.status}`);
      data = (await res.json()) as typeof data;
      if (data === null || typeof data !== 'object') throw new Error('siteverify unreadable body');
    } catch {
      throw new SiteverifyUnavailableError('Cloudflare siteverify unavailable');
    }
    const errorCodes = Array.isArray(data['error-codes']) ? (data['error-codes'] as unknown[]).filter((c): c is string => typeof c === 'string') : [];
    if (errorCodes.some((c) => CLOUDFLARE_INTERNAL_ERROR_CODES.includes(c))) throw new SiteverifyUnavailableError('Cloudflare internal error');
    return { success: data.success === true, errorCodes };
  }
}
