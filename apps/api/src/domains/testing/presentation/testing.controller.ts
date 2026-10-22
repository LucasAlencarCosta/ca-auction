import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ZodPipe } from '../../../shared/zod.pipe';
import { TestingService } from '../application/testing.service';
import { ClockInput, clockInputSchema } from '../domain/clock-input';
import { TestModeGuard } from './test-mode.guard';

/** /api/test/*: reset, clock, run-closer. POST /api/test/catalog belongs to the catalog domain. */
@Controller('test')
@UseGuards(TestModeGuard)
export class TestingController {
  constructor(private testing: TestingService) {}

  @Post('reset') @HttpCode(204)
  async reset(): Promise<void> { await this.testing.reset(); }

  @Post('clock') @HttpCode(200)
  setClock(@Body(new ZodPipe(clockInputSchema)) body: ClockInput): { serverNow: string } { return this.testing.setClock(body); }

  @Post('run-closer') @HttpCode(200)
  runCloser(): Promise<{ closed: number }> { return this.testing.runCloser(); }
}
