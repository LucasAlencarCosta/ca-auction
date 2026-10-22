import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SecurityService } from './application/security.service';
import { CloudflareTurnstileClient } from './infrastructure/cloudflare-turnstile.client';
import { TurnstileController } from './presentation/turnstile.controller';
import { TurnstileGuard } from './presentation/turnstile.guard';

/**
 * Security domain: invisible Cloudflare Turnstile on ALL routes (BR-SEC-01..09, UC27).
 *
 * How the web uses it:
 *  1. Render the invisible widget (site key from the web env) and obtain a token.
 *  2. Reads (GET) and the Socket.IO handshake: before the first read, and again every ~4 minutes, call
 *     `POST /api/turnstile/verify {token}` -> 204 + httpOnly cookie `ts_pass` (TTL RULES.TURNSTILE_PASS_TTL_MS).
 *     Later GETs just carry the cookie (same-origin credentials). No pass -> 403 TURNSTILE_FAILED.
 *  3. Writes (POST/PUT/PATCH/DELETE): obtain a NEW token for every request and send it in the
 *     `cf-turnstile-response` header. Tokens are single use (reuse -> 403): reset the widget after each use.
 *  4. A 403 TURNSTILE_FAILED carries data.reason (TOKEN_MISSING, TOKEN_INVALID, TOKEN_REUSED, PASS_MISSING,
 *     PASS_INVALID, PASS_EXPIRED, VERIFICATION_UNAVAILABLE): show a simple message + "Try again" (refresh the
 *     token/pass and repeat). VERIFICATION_UNAVAILABLE = Cloudflare is down (fail closed, BR-SEC-07).
 *  Exempt: GET /api/health, POST /api/turnstile/verify, and /api/test/* (only with TEST_MODE=1).
 *  TURNSTILE_ENFORCE=0 disables the check (unit tests of other domains only).
 *
 * Realtime: call `SecurityService.verifyPassFromCookieHeader(handshake.headers.cookie)` (this module is @Global).
 * The guard is registered as APP_GUARD; app.module.ts imports this module before AuthModule so it runs first.
 */
@Global()
@Module({
  controllers: [TurnstileController],
  providers: [SecurityService, CloudflareTurnstileClient, { provide: APP_GUARD, useClass: TurnstileGuard }],
  exports: [SecurityService],
})
export class SecurityModule {}
