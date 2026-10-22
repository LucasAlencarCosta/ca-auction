import { Injectable } from '@nestjs/common';
import { EVT, Page, RULES, Wallet, WalletEntryType, WalletEntryView } from '@leiloes/shared';
import { AppError } from '../../../shared/app-error';
import { ClockService } from '../../../shared/clock.service';
import { Db, PrismaService, Tx } from '../../../shared/prisma.service';
import { RealtimeService } from '../../realtime/application/realtime.service';
import { WalletRow, isNonNegativeViolation, isValidDeposit, missingFor, nextEntryTime, normalizePage, toWallet } from '../domain/wallet';

export interface LotRef { id: string; title: string }

/** Public API of the payments domain: simulated wallet + ledger (BR-WALLET-01..08). */
@Injectable()
export class PaymentsService {
  constructor(private prisma: PrismaService, private clock: ClockService, private realtime: RealtimeService) {}

  /** User balances; creates the (zeroed) row when it does not exist yet. */
  async getWallet(userId: string, db: Db = this.prisma): Promise<Wallet> {
    const found = await db.wallet.findUnique({ where: { userId } });
    if (found) return toWallet(found);
    await db.wallet.createMany({ data: [{ userId }], skipDuplicates: true });
    return toWallet(await db.wallet.findUniqueOrThrow({ where: { userId } }));
  }

  /**
   * Ensures the rows exist and locks them with SELECT ... FOR UPDATE in ascending userId order
   * (deadlock-free between transactions touching the same wallets). Returns the locked balances.
   */
  private async lock(tx: Db, userIds: string[]): Promise<Map<string, WalletRow>> {
    const ids = [...new Set(userIds)].sort();
    await tx.wallet.createMany({ data: ids.map((userId) => ({ userId })), skipDuplicates: true });
    const rows = await tx.$queryRaw<(WalletRow & { userId: string })[]>`
      SELECT "userId", "totalCents", "committedCents" FROM wallets WHERE "userId" = ANY(${ids}::text[]) ORDER BY "userId" FOR UPDATE`;
    return new Map(rows.map((r) => [r.userId, r]));
  }

  /** Writes a ledger entry. The caller holds the wallet lock, so `createdAt` is strictly increasing per user (BR-WALLET-07). */
  private async entry(tx: Db, userId: string, type: WalletEntryType, amountCents: number, lot: LotRef | null, idempotencyKey?: string) {
    const last = await tx.walletEntry.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    const createdAt = nextEntryTime(this.clock.now(), last?.createdAt ?? null);
    return tx.walletEntry.create({
      data: { userId, type, amountCents, lotId: lot?.id ?? null, lotTitle: lot?.title ?? null, idempotencyKey: idempotencyKey ?? null, createdAt },
    });
  }

  /** BR-WALLET-03/05/06: commits `cents` of the available balance. Must run inside a $transaction. Does not emit. */
  async commit(tx: Tx, userId: string, cents: number, lot: LotRef): Promise<Wallet> {
    const w = (await this.lock(tx, [userId])).get(userId)!;
    const insufficient = () =>
      new AppError('BID_INSUFFICIENT_BALANCE', { availableCents: w.totalCents - w.committedCents, missingCents: missingFor(w, cents) });
    if (missingFor(w, cents) > 0) throw insufficient();
    try {
      const updated = await tx.wallet.update({ where: { userId }, data: { committedCents: { increment: cents } } });
      await this.entry(tx, userId, 'COMMIT', cents, lot);
      return toWallet(updated);
    } catch (e) {
      if (isNonNegativeViolation(e)) throw insufficient();
      throw e;
    }
  }

  /** BR-WALLET-04: gives `cents` back to the available balance (outbid / cancelled lot). Does not emit. */
  async release(tx: Tx, userId: string, cents: number, lot: LotRef): Promise<Wallet> {
    await this.lock(tx, [userId]);
    const updated = await tx.wallet.update({ where: { userId }, data: { committedCents: { decrement: cents } } });
    await this.entry(tx, userId, 'RELEASE', cents, lot);
    return toWallet(updated);
  }

  /** Settlement: the winner pays (committed and total drop), the seller receives on total (BR-WALLET-08). Does not emit. */
  async settle(tx: Tx, p: { winnerId: string; sellerId: string; cents: number; lot: LotRef }): Promise<{ winner: Wallet; seller: Wallet }> {
    await this.lock(tx, [p.winnerId, p.sellerId]);
    const winner = await tx.wallet.update({ where: { userId: p.winnerId }, data: { committedCents: { decrement: p.cents }, totalCents: { decrement: p.cents } } });
    const seller = await tx.wallet.update({ where: { userId: p.sellerId }, data: { totalCents: { increment: p.cents } } });
    await this.entry(tx, p.winnerId, 'SETTLEMENT_DEBIT', p.cents, p.lot);
    await this.entry(tx, p.sellerId, 'SETTLEMENT_CREDIT', p.cents, p.lot);
    return { winner: toWallet(winner), seller: toWallet(seller) };
  }

  /** BR-WALLET-02: simulated deposit credited immediately. Idempotent per (userId, idempotencyKey). Emits after commit. */
  async deposit(userId: string, cents: number, idempotencyKey?: string): Promise<Wallet> {
    if (!isValidDeposit(cents, RULES.MAX_DEPOSIT_CENTS)) throw new AppError('DEPOSIT_INVALID_AMOUNT');
    const result = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, [userId]); // serializes deposits of the same user, so the key check below is race-free
      if (idempotencyKey) {
        const dup = await tx.walletEntry.findUnique({ where: { userId_idempotencyKey: { userId, idempotencyKey } } });
        if (dup) return { wallet: await this.getWallet(userId, tx), fresh: false };
      }
      const updated = await tx.wallet.update({ where: { userId }, data: { totalCents: { increment: cents } } });
      await this.entry(tx, userId, 'DEPOSIT', cents, null, idempotencyKey);
      return { wallet: toWallet(updated), fresh: true };
    });
    if (result.fresh) await this.emitWallet(userId);
    return result.wallet;
  }

  /** BR-WALLET-07: ledger, newest first. */
  async entries(userId: string, page: number): Promise<Page<WalletEntryView>> {
    const pageSize = RULES.PAGE_SIZE;
    const current = normalizePage(page);
    const [total, rows] = await Promise.all([
      this.prisma.walletEntry.count({ where: { userId } }),
      this.prisma.walletEntry.findMany({ where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (current - 1) * pageSize, take: pageSize }),
    ]);
    return {
      items: rows.map((r) => ({ id: r.id, type: r.type as WalletEntryType, amountCents: r.amountCents, lotId: r.lotId, lotTitle: r.lotTitle, createdAt: r.createdAt.toISOString() })),
      page: current,
      pageSize,
      total,
    };
  }

  /** Emits `wallet:updated` to the user room. Callers invoke it AFTER their transaction commits. */
  async emitWallet(userId: string): Promise<void> {
    this.realtime.emitToUser(userId, EVT.WALLET, await this.getWallet(userId));
  }
}
