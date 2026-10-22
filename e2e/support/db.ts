import { randomUUID } from 'node:crypto';
import { Pool, PoolClient, types } from 'pg';
import { DATABASE_URL } from './env';

// Prisma stores DateTime as `timestamp(3)` in UTC: read it back as UTC.
types.setTypeParser(1114, (s) => new Date(s.replace(' ', 'T') + 'Z'));

/** Which table(s) a tampering helper touches: the `bids` table, the audit chain, or both (attacker covering tracks). */
export type TamperTarget = 'bids' | 'audit' | 'both';

export interface BidRow { id: string; lotId: string; seq: number; bidderId: string; amountCents: number; createdAt: Date }
export interface AuditRow { id: string; lotId: string; seq: number; type: string; payload: any; prevHash: string; hash: string; createdAt: Date }

const utc = (d: Date | string) => new Date(d).toISOString().replace('T', ' ').replace('Z', '');

/**
 * Direct SQL access to leiloes_e2e (BR-QA-10): read helpers for assertions and tampering helpers for UC18.
 * Tampering never touches `lots.chainHead`/`receipts.chainHead`, which is exactly what the audit must use to catch removals.
 * Column names are Prisma's camelCase (quoted); tables: "User", "Role", wallets, wallet_entries, lots, bids, audit_entries, receipts (Prisma default names are quoted PascalCase).
 */
export class TestDb {
  readonly pool = new Pool({ connectionString: DATABASE_URL, max: 4 });

  async close() { await this.pool.end(); }

  async query<T = any>(sql: string, params: unknown[] = []): Promise<T[]> { return (await this.pool.query(sql, params)).rows as T[]; }
  async one<T = any>(sql: string, params: unknown[] = []): Promise<T | null> { return (await this.query<T>(sql, params))[0] ?? null; }
  async count(table: string, where = 'TRUE', params: unknown[] = []): Promise<number> {
    return Number((await this.one<{ n: string }>(`SELECT count(*) AS n FROM "${table}" WHERE ${where}`, params))!.n);
  }
  private async tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect();
    try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  // ---------- reads ----------
  userByEmail(email: string) { return this.one<{ id: string; email: string; displayName: string; roleId: string }>('SELECT id, email, "displayName", "roleId" FROM "User" WHERE email = $1', [email]); }
  wallet(userId: string) { return this.one<{ userId: string; totalCents: number; committedCents: number }>('SELECT * FROM wallets WHERE "userId" = $1', [userId]); }
  walletEntries(userId: string) { return this.query('SELECT * FROM wallet_entries WHERE "userId" = $1 ORDER BY "createdAt", id', [userId]); }
  lot(lotId: string) { return this.one('SELECT * FROM lots WHERE id = $1', [lotId]); }
  bids(lotId: string) { return this.query<BidRow>('SELECT * FROM bids WHERE "lotId" = $1 ORDER BY seq', [lotId]); }
  auditEntries(lotId: string) { return this.query<AuditRow>('SELECT * FROM audit_entries WHERE "lotId" = $1 ORDER BY seq', [lotId]); }
  receipt(lotId: string) { return this.one('SELECT * FROM receipts WHERE "lotId" = $1', [lotId]); }

  /** Test shortcut: sets a user's total balance directly (no ledger entry). */
  async setWalletTotal(userId: string, totalCents: number) {
    await this.query(
      'INSERT INTO wallets ("userId", "totalCents", "committedCents") VALUES ($1, $2, 0) ON CONFLICT ("userId") DO UPDATE SET "totalCents" = $2',
      [userId, totalCents],
    );
  }

  // ---------- tampering (UC18) ----------
  private async bidId(lotId: string, bidSeq: number): Promise<string> {
    const row = await this.one<{ id: string }>('SELECT id FROM bids WHERE "lotId" = $1 AND seq = $2', [lotId, bidSeq]);
    if (!row) throw new Error(`tamper: lot ${lotId} has no bid #${bidSeq}`);
    return row.id;
  }
  private touchesBids(t: TamperTarget) { return t === 'bids' || t === 'both'; }
  private touchesAudit(t: TamperTarget) { return t === 'audit' || t === 'both'; }
  private setAuditPayload(lotId: string, bidId: string, key: string, jsonValue: string) {
    return this.query(`UPDATE audit_entries SET payload = jsonb_set(payload, $3::text[], $4::jsonb) WHERE "lotId" = $1 AND type = 'BID' AND payload->>'bidId' = $2`, [lotId, bidId, `{${key}}`, jsonValue]);
  }

  /** Changes the amount of the bid with sequence `bidSeq` (1-based among bids). */
  async changeBidAmount(lotId: string, bidSeq: number, amountCents: number, target: TamperTarget = 'bids') {
    const id = await this.bidId(lotId, bidSeq);
    if (this.touchesBids(target)) await this.query('UPDATE bids SET "amountCents" = $2 WHERE id = $1', [id, amountCents]);
    if (this.touchesAudit(target)) await this.setAuditPayload(lotId, id, 'amountCents', JSON.stringify(amountCents));
  }

  /** Attributes the bid to another user. */
  async swapBidder(lotId: string, bidSeq: number, newBidderId: string, target: TamperTarget = 'bids') {
    const id = await this.bidId(lotId, bidSeq);
    if (this.touchesBids(target)) await this.query('UPDATE bids SET "bidderId" = $2 WHERE id = $1', [id, newBidderId]);
    if (this.touchesAudit(target)) await this.setAuditPayload(lotId, id, 'bidderId', JSON.stringify(newBidderId));
  }

  /** Moves the bid to another instant. */
  async changeBidTime(lotId: string, bidSeq: number, at: Date | string, target: TamperTarget = 'bids') {
    const id = await this.bidId(lotId, bidSeq);
    if (this.touchesBids(target)) await this.query('UPDATE bids SET "createdAt" = $2::timestamp WHERE id = $1', [id, utc(at)]);
    if (this.touchesAudit(target)) await this.setAuditPayload(lotId, id, 'at', JSON.stringify(new Date(at).toISOString()));
  }

  /** Removes one bid (and, for target 'audit'/'both', its chain entry; the other entries keep their old seq/hash). */
  async deleteBid(lotId: string, bidSeq: number, target: TamperTarget = 'both') {
    const id = await this.bidId(lotId, bidSeq);
    if (this.touchesAudit(target)) await this.query(`DELETE FROM audit_entries WHERE "lotId" = $1 AND type = 'BID' AND payload->>'bidId' = $2`, [lotId, id]);
    if (this.touchesBids(target)) await this.query('DELETE FROM bids WHERE id = $1', [id]);
  }

  /** Removes a bid that is neither the first nor the last (needs at least 3 bids). Returns the removed bid seq. */
  async deleteMiddleBid(lotId: string, target: TamperTarget = 'both'): Promise<number> {
    const n = await this.count('bids', '"lotId" = $1', [lotId]);
    if (n < 3) throw new Error(`tamper: lot ${lotId} has ${n} bids, a middle bid needs at least 3`);
    const seq = Math.ceil(n / 2);
    await this.deleteBid(lotId, seq, target);
    return seq;
  }

  /** Removes the most recent bid. Returns the removed bid seq. */
  async deleteLastBid(lotId: string, target: TamperTarget = 'both'): Promise<number> {
    const row = await this.one<{ seq: number }>('SELECT max(seq) AS seq FROM bids WHERE "lotId" = $1', [lotId]);
    if (!row?.seq) throw new Error(`tamper: lot ${lotId} has no bids`);
    await this.deleteBid(lotId, row.seq, target);
    return row.seq;
  }

  /** Appends a forged bid (the attacker cannot compute the HMAC, so the chain entry carries a fake hash). Returns the new bid id. */
  async insertBid(lotId: string, bid: { bidderId: string; amountCents: number; at?: Date | string }, target: TamperTarget = 'both'): Promise<string> {
    const id = randomUUID();
    const at = new Date(bid.at ?? Date.now());
    await this.tx(async (c) => {
      if (this.touchesBids(target)) {
        const { rows } = await c.query('SELECT coalesce(max(seq), 0) + 1 AS seq FROM bids WHERE "lotId" = $1', [lotId]);
        await c.query('INSERT INTO bids (id, "lotId", seq, "bidderId", "amountCents", "createdAt") VALUES ($1, $2, $3, $4, $5, $6::timestamp)', [id, lotId, rows[0].seq, bid.bidderId, bid.amountCents, utc(at)]);
      }
      if (this.touchesAudit(target)) {
        const { rows } = await c.query('SELECT seq, hash FROM audit_entries WHERE "lotId" = $1 ORDER BY seq DESC LIMIT 1', [lotId]);
        const payload = { bidId: id, bidderId: bid.bidderId, amountCents: bid.amountCents, at: at.toISOString() };
        await c.query(
          `INSERT INTO audit_entries (id, "lotId", seq, type, payload, "prevHash", hash, "createdAt") VALUES ($1, $2, $3, 'BID', $4::jsonb, $5, $6, $7::timestamp)`,
          [randomUUID(), lotId, (rows[0]?.seq ?? 0) + 1, JSON.stringify(payload), rows[0]?.hash ?? 'GENESIS', 'f'.repeat(64), utc(at)],
        );
      }
    });
    return id;
  }

  /** Swaps the order of two bids (their seq values; for the chain, the seq of their entries). */
  async swapOrder(lotId: string, bidSeqA: number, bidSeqB: number, target: TamperTarget = 'both') {
    const idA = await this.bidId(lotId, bidSeqA);
    const idB = await this.bidId(lotId, bidSeqB);
    await this.tx(async (c) => {
      if (this.touchesBids(target)) {
        await c.query('UPDATE bids SET seq = -1 WHERE id = $1', [idA]);
        await c.query('UPDATE bids SET seq = $2 WHERE id = $1', [idB, bidSeqA]);
        await c.query('UPDATE bids SET seq = $2 WHERE id = $1', [idA, bidSeqB]);
      }
      if (this.touchesAudit(target)) {
        const find = async (bidId: string) => (await c.query(`SELECT id, seq FROM audit_entries WHERE "lotId" = $1 AND type = 'BID' AND payload->>'bidId' = $2`, [lotId, bidId])).rows[0];
        const a = await find(idA);
        const b = await find(idB);
        if (!a || !b) throw new Error('tamper: chain entries not found for the bids');
        await c.query('UPDATE audit_entries SET seq = -1 WHERE id = $1', [a.id]);
        await c.query('UPDATE audit_entries SET seq = $2 WHERE id = $1', [b.id, a.seq]);
        await c.query('UPDATE audit_entries SET seq = $2 WHERE id = $1', [a.id, b.seq]);
      }
    });
  }
}
