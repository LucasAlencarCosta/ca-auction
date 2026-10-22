import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ClockService } from '../../../../shared/clock.service';
import { SettlementService } from './settlement.service';

const TICK_MS = 1000;

/**
 * BR-TIME-05: opening and closing happen on time with nobody connected. Runs once at boot (catch-up after downtime)
 * and then every second. Disabled with SETTLEMENT_TICKER=0 (unit tests drive the service directly).
 */
@Injectable()
export class SettlementTicker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger(SettlementTicker.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private lastTick: Date | null = null;

  constructor(private settlement: SettlementService, private clock: ClockService) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.SETTLEMENT_TICKER === '0') return;
    await this.tick(); // catch-up for lots that ended while the server was down
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** One pass. Overlapping passes are skipped (a slow pass must not pile up). */
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = this.clock.now();
      const since = this.lastTick ?? now;
      this.lastTick = now;
      await this.settlement.announceOpened(since, now);
      await this.settlement.closeDueLots();
    } catch (e) {
      this.log.error(`Settlement tick failed: ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
