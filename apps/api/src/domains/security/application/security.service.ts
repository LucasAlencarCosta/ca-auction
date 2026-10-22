import { Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import type { Response } from 'express';
import { RULES, TURNSTILE_PASS_COOKIE } from '@leiloes/shared';
import { cfg } from '../../../config';
import { AppError } from '../../../shared/app-error';
import { ClockService } from '../../../shared/clock.service';
import { CLOUDFLARE_REUSED_CODE, MAX_TOKEN_LENGTH, TurnstileFailReason, parseCookie } from '../domain/turnstile.rules';
import { CloudflareTurnstileClient, SiteverifyUnavailableError } from '../infrastructure/cloudflare-turnstile.client';

export interface VerifyResult {
  success: boolean;
  errorCodes: string[];
}

/** Every Turnstile refusal is TURNSTILE_FAILED (403) with a short `data.reason` (BR-SEC-06/07/09). */
export const turnstileFail = (reason: TurnstileFailReason) => new AppError('TURNSTILE_FAILED', { reason });

/** Public API of the security domain: token verification (Cloudflare) and the signed read pass. */
@Injectable()
export class SecurityService {
  constructor(private clock: ClockService, private cloudflare: CloudflareTurnstileClient) {}

  /**
   * Validates a token at Cloudflare (BR-SEC-03). Tokens are single use: success is NEVER cached (BR-SEC-04).
   * Cloudflare unreachable/timeout/5xx/unreadable -> fail closed with VERIFICATION_UNAVAILABLE (BR-SEC-07).
   */
  async verifyToken(token: string | undefined | null, ip?: string): Promise<VerifyResult> {
    if (!token || typeof token !== 'string' || token.length > MAX_TOKEN_LENGTH) return { success: false, errorCodes: ['missing-input-response'] };
    try {
      return await this.cloudflare.siteverify(token, ip);
    } catch (e) {
      if (e instanceof SiteverifyUnavailableError) throw turnstileFail('VERIFICATION_UNAVAILABLE');
      throw e;
    }
  }

  /** Verifies the token and throws TURNSTILE_FAILED when missing, rejected or already used. */
  async assertToken(token: string | undefined | null, ip?: string): Promise<void> {
    if (!token) throw turnstileFail('TOKEN_MISSING');
    const r = await this.verifyToken(token, ip);
    if (r.success) return;
    throw turnstileFail(r.errorCodes.includes(CLOUDFLARE_REUSED_CODE) ? 'TOKEN_REUSED' : 'TOKEN_INVALID');
  }

  private sign(payload: string): string {
    return createHmac('sha256', cfg().jwtSecret).update(`turnstile-pass:${payload}`).digest('base64url');
  }

  /** Issues the read pass: httpOnly signed cookie `exp.HMAC`, valid for RULES.TURNSTILE_PASS_TTL_MS (BR-SEC-05). */
  issuePass(res: Response): void {
    const exp = String(this.clock.now().getTime() + RULES.TURNSTILE_PASS_TTL_MS);
    res.cookie(TURNSTILE_PASS_COOKIE, `${exp}.${this.sign(exp)}`, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.COOKIE_SECURE === '1',
      maxAge: RULES.TURNSTILE_PASS_TTL_MS,
      path: '/',
    });
  }

  /** Checks signature and expiry of a pass value. Returns null when valid, otherwise the refusal reason. */
  checkPass(value: string | undefined | null): TurnstileFailReason | null {
    if (!value || typeof value !== 'string') return 'PASS_MISSING';
    const [exp, sig, extra] = value.split('.');
    if (!exp || !sig || extra !== undefined || !/^\d{1,16}$/.test(exp)) return 'PASS_INVALID';
    const a = Buffer.from(sig);
    const b = Buffer.from(this.sign(exp));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return 'PASS_INVALID';
    return Number(exp) > this.clock.now().getTime() ? null : 'PASS_EXPIRED';
  }

  hasValidPass(req: { cookies?: Record<string, string> }): boolean {
    return this.checkPass(req.cookies?.[TURNSTILE_PASS_COOKIE]) === null;
  }

  /** For the Socket.IO handshake: takes the raw `Cookie` header (BR-SEC-05). */
  verifyPassFromCookieHeader(cookieHeader: string | undefined | null): boolean {
    return this.checkPass(parseCookie(cookieHeader, TURNSTILE_PASS_COOKIE)) === null;
  }
}
