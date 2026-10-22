import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { ClockService } from '../../../shared/clock.service';
import { PrismaService } from '../../../shared/prisma.service';
import { seedScenario } from '../../../seed/scenario';
import { RbacService } from '../../auth/application/rbac.service';
import type { ClockInput } from '../domain/clock-input';

/**
 * Test-mode operations (F12, BR-QA-06/08). Only reachable through the controller, which is guarded by TEST_MODE=1.
 * Services of domains that may not exist yet (settlement, catalog) are resolved lazily so boot never breaks.
 */
@Injectable()
export class TestingService {
  constructor(
    private prisma: PrismaService,
    private clock: ClockService,
    private rbac: RbacService,
    private moduleRef: ModuleRef,
  ) {}

  /** Wipes every table, recreates roles/permissions, seeds the base scenario and resets the clock. */
  async reset(): Promise<void> {
    const rows = await this.prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\_prisma%'`;
    if (rows.length) {
      const list = rows.map((r) => `"public"."${r.tablename.replace(/"/g, '""')}"`).join(', ');
      await this.prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
    }
    this.clock.reset();
    // back to the real catalog provider behaviour, when the catalog domain is present
    const catalog = await this.resolve('../../catalog/application/catalog.service', 'CatalogService');
    if (catalog?.setMode) await catalog.setMode('normal');
    await this.rbac.ensureBaseData();
    await seedScenario(this.prisma, this.clock);
  }

  setClock(input: ClockInput): { serverNow: string } {
    if (input.reset) this.clock.reset();
    if (input.now) this.clock.setNow(new Date(input.now));
    if (input.advanceMs) this.clock.advance(input.advanceMs);
    return { serverNow: this.clock.now().toISOString() };
  }

  /** Closes due lots right now (BR-TIME-05). Returns {closed:0} while the settlement service does not exist. */
  async runCloser(): Promise<{ closed: number }> {
    const settlement = await this.resolve('../../auctions/application/settlement/settlement.service', 'SettlementService');
    if (!settlement?.closeDueLots) return { closed: 0 };
    const closed = await settlement.closeDueLots();
    return { closed: typeof closed === 'number' ? closed : 0 };
  }

  /** Dynamic import + non-strict DI lookup; null when the file or provider is absent (never throws). */
  private async resolve(relativePath: string, className: string): Promise<any | null> {
    try {
      const path = relativePath; // variable specifier: compilation does not require the file to exist
      const mod = await import(path);
      return this.moduleRef.get(mod[className], { strict: false });
    } catch {
      return null;
    }
  }
}
