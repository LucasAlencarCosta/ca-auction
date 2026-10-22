import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ZodPipe } from '../../../shared/zod.pipe';
import { SecurityService } from '../application/security.service';

const verifySchema = z.object({ token: z.string().min(1).max(2048) });

@Controller('turnstile')
export class TurnstileController {
  constructor(private security: SecurityService) {}

  /** Exchanges a fresh token for a read pass (cookie ts_pass). Exempt from the guard (UC27). */
  @Post('verify') @HttpCode(204)
  async verify(@Body(new ZodPipe(verifySchema)) body: { token: string }, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.security.assertToken(body.token, req.ip);
    this.security.issuePass(res);
  }
}
