import { Controller, Get, Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { ClockService } from './clock.service';

@Controller()
class HealthController {
  constructor(private clock: ClockService) {}
  @Get('time') time() { return { serverNow: this.clock.now().toISOString() }; }
  @Get('health') health() { return { ok: true }; }
}

/** Shared kernel: database, clock, health. Domains depend on it; it depends on no domain. */
@Global()
@Module({ providers: [PrismaService, ClockService], controllers: [HealthController], exports: [PrismaService, ClockService] })
export class KernelModule {}
