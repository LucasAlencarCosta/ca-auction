import { Controller, Get, Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { ClockService } from './clock.service';

@Controller()
class HealthController {
  constructor(private clock: ClockService) {}
  @Get('time') time() { return { serverNow: this.clock.now().toISOString() }; }
  @Get('health') health() { return { ok: true }; }
}

@Global()
@Module({ providers: [PrismaService, ClockService], controllers: [HealthController], exports: [PrismaService, ClockService] })
export class CommonModule {}
