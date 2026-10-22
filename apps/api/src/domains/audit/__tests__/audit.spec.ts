import { AuditView } from '@leiloes/shared';
import { createTestApp, TestApp } from '../../../../test/app';
import { createLotWithBids, LotFixture } from '../../../../test/audit-fixtures';
import { pseudonymFor } from '../../../shared/pseudonym';
import { cfg } from '../../../config';
import { AuditService } from '../application/audit.service';
import { computeHash } from '../domain/chain';

/**
 * Tamper-evidence of the bid history (BR-AUD-01..08, BR-PRIV-01/02, UC18, UC19). All tampering is done with raw SQL / prisma,
 * bypassing the application, exactly like someone with database access would.
 * Story: audit seq 1 BID, 2 BID, 3 EXTENSION, 4 BID, 5 CLOSED (bids table seq 1..3).
 */
describe('audit domain', () => {
  let t: TestApp;
  let audit: AuditService;
  beforeAll(async () => {
    t = await createTestApp();
    audit = t.app.get(AuditService);
  });
  afterAll(async () => { await t.close(); });

  const story = (over: Parameters<typeof createLotWithBids>[1] = {}) =>
    createLotWithBids(t, {
      steps: [
        { kind: 'bid', bidder: 0, amountCents: 1500 },
        { kind: 'bid', bidder: 1, amountCents: 1600 },
        { kind: 'extend', addedMs: 30_000 },
        { kind: 'bid', bidder: 0, amountCents: 1700 },
        { kind: 'close' },
      ],
      ...over,
    });
  const view = async (lotId: string) => (await t.http().get(`/api/lots/${lotId}/audit`).expect(200)).body as AuditView;
  const sql = (q: TemplateStringsArray, ...v: unknown[]) => t.prisma.$executeRaw(q, ...v);

  describe('intact histories', () => {
    it('reports INTACT for a lot with bids, an extension and a closing (BR-AUD-02, BR-AUD-07)', async () => {
      const f = await story();
      const v = await view(f.lotId);
      expect(v.status).toBe('INTACT');
      expect(v.firstBrokenSeq).toBeNull();
      expect(v.entries.map((e) => [e.seq, e.type, e.ok])).toEqual([[1, 'BID', true], [2, 'BID', true], [3, 'EXTENSION', true], [4, 'BID', true], [5, 'CLOSED', true]]);
      expect(v.entries[0].amountCents).toBe(1500);
      expect(v.entries[2].meta).toMatchObject({ addedMs: 30_000 });
      expect(v.entries[4]).toMatchObject({ amountCents: 1700, meta: { outcome: 'SOLD' } });
      expect(v.lot.id).toBe(f.lotId);
      expect(v.lot.bidCount).toBe(3);
      expect(v.verifiedAt).toBeTruthy();
    });
    it('reports INTACT for a cancelled lot and for a lot without entries (BR-AUD-07)', async () => {
      const cancelled = await createLotWithBids(t, { steps: [{ kind: 'cancel' }] });
      const v = await view(cancelled.lotId);
      expect(v.status).toBe('INTACT');
      expect(v.entries.map((e) => e.type)).toEqual(['CANCELLED']);
      const empty = await createLotWithBids(t, { steps: [] });
      expect((await view(empty.lotId)).status).toBe('INTACT');
    });
    it('works for a lot that is still live (BR-AUD-01)', async () => {
      const f = await createLotWithBids(t, { bids: [1200, 1300] });
      const v = await view(f.lotId);
      expect(v.lot.state).toBe('LIVE');
      expect(v.status).toBe('INTACT');
      expect(v.entries).toHaveLength(2);
    });
    it('verify() mirrors the view', async () => {
      const f = await story();
      expect(await audit.verify(f.lotId)).toMatchObject({ status: 'INTACT', firstBrokenSeq: null, problems: [] });
    });
    it('is public: no session cookie needed (BR-AUD-01)', async () => {
      const f = await story();
      await t.http().get(`/api/lots/${f.lotId}/audit`).expect(200);
    });
    it('returns LOT_NOT_FOUND for an unknown lot', async () => {
      const r = await t.http().get('/api/lots/00000000-0000-4000-8000-000000000000/audit').expect(404);
      expect(r.body.code).toBe('LOT_NOT_FOUND');
    });
    it('stores the head in lots.chainHead and in the receipt (BR-AUD-04)', async () => {
      const f = await story();
      const lot = await t.prisma.lot.findUniqueOrThrow({ where: { id: f.lotId }, include: { receipt: true } });
      expect(lot.chainHead).toBe(f.entries[4].hash);
      expect(lot.receipt?.chainHead).toBe(lot.chainHead);
    });
  });

  describe('tampering inside the chain (BR-AUD-03, BR-AUD-05)', () => {
    const expectTampered = async (f: LotFixture, firstBrokenSeq: number) => {
      const v = await view(f.lotId);
      expect(v.status).toBe('TAMPERED');
      expect(v.firstBrokenSeq).toBe(firstBrokenSeq);
      for (const e of v.entries) expect(e.ok).toBe(e.seq < firstBrokenSeq);
      expect((await audit.verify(f.lotId)).firstBrokenSeq).toBe(firstBrokenSeq);
    };

    it('recomputes on every access: tampering after a clean read is noticed', async () => {
      const f = await story();
      expect((await view(f.lotId)).status).toBe('INTACT');
      await sql`UPDATE audit_entries SET payload = jsonb_set(payload, '{amountCents}', '1'::jsonb) WHERE "lotId" = ${f.lotId} AND seq = 1`;
      await expectTampered(f, 1);
    });
    it('detects a changed amount', async () => {
      const f = await story();
      await sql`UPDATE audit_entries SET payload = jsonb_set(payload, '{amountCents}', '99999'::jsonb) WHERE "lotId" = ${f.lotId} AND seq = 2`;
      await expectTampered(f, 2);
    });
    it('detects a changed bidder', async () => {
      const f = await story();
      await sql`UPDATE audit_entries SET payload = jsonb_set(payload, '{bidderId}', to_jsonb(${f.bidders[0].user.id}::text)) WHERE "lotId" = ${f.lotId} AND seq = 2`;
      await expectTampered(f, 2);
    });
    it('detects a changed time (entry timestamp and payload time)', async () => {
      const a = await story();
      await sql`UPDATE audit_entries SET "createdAt" = "createdAt" + interval '1 minute' WHERE "lotId" = ${a.lotId} AND seq = 4`;
      await expectTampered(a, 4);
      const b = await story();
      await sql`UPDATE audit_entries SET payload = jsonb_set(payload, '{at}', '"2020-01-01T00:00:00.000Z"'::jsonb) WHERE "lotId" = ${b.lotId} AND seq = 1`;
      await expectTampered(b, 1);
    });
    it('detects an extension rewritten to be shorter', async () => {
      const f = await story();
      await sql`UPDATE audit_entries SET payload = jsonb_set(payload, '{addedMs}', '0'::jsonb) WHERE "lotId" = ${f.lotId} AND seq = 3`;
      await expectTampered(f, 3);
    });
    it('detects an entry removed from the middle', async () => {
      const f = await story();
      await sql`DELETE FROM audit_entries WHERE "lotId" = ${f.lotId} AND seq = 2`;
      await expectTampered(f, 2);
    });
    it('detects removal of the LAST entry and points to the next expected seq', async () => {
      const f = await story();
      await sql`DELETE FROM audit_entries WHERE "lotId" = ${f.lotId} AND seq = 5`;
      await expectTampered(f, 5);
    });
    it('detects removal of the last BID of a live lot (bids table and counters left alone)', async () => {
      const f = await createLotWithBids(t, { bids: [1200, 1300, 1400] });
      await sql`DELETE FROM audit_entries WHERE "lotId" = ${f.lotId} AND seq = 3`;
      await expectTampered(f, 3);
    });
    it('detects removal of several last entries', async () => {
      const f = await story();
      await sql`DELETE FROM audit_entries WHERE "lotId" = ${f.lotId} AND seq >= 4`;
      await expectTampered(f, 4);
    });
    it('detects removal of the last entries even when the attacker also rewinds lots.chainHead, via the receipt (BR-AUD-04)', async () => {
      const f = await story();
      await sql`DELETE FROM audit_entries WHERE "lotId" = ${f.lotId} AND seq = 5`;
      await sql`UPDATE lots SET "chainHead" = ${f.entries[3].hash} WHERE id = ${f.lotId}`;
      await expectTampered(f, 5);
    });
    it('detects an inserted entry', async () => {
      const f = await story();
      await sql`INSERT INTO audit_entries (id, "lotId", seq, type, payload, "prevHash", hash, "createdAt")
        VALUES (gen_random_uuid()::text, ${f.lotId}, 6, 'BID', ${JSON.stringify({ bidId: 'x', bidderId: f.bidders[0].user.id, amountCents: 5000, at: new Date().toISOString() })}::jsonb,
          ${f.entries[4].hash}, ${'a'.repeat(64)}, now())`;
      await expectTampered(f, 6);
    });
    it('detects an entry inserted in the middle with the later ones renumbered', async () => {
      const f = await story();
      await sql`UPDATE audit_entries SET seq = seq + 1000 WHERE "lotId" = ${f.lotId} AND seq >= 3`;
      await sql`UPDATE audit_entries SET seq = seq - 999 WHERE "lotId" = ${f.lotId} AND seq >= 1000`;
      await sql`INSERT INTO audit_entries (id, "lotId", seq, type, payload, "prevHash", hash, "createdAt")
        VALUES (gen_random_uuid()::text, ${f.lotId}, 3, 'BID', '{}'::jsonb, ${f.entries[1].hash}, ${'b'.repeat(64)}, now())`;
      await expectTampered(f, 3);
    });
    it('detects swapped order', async () => {
      const f = await story();
      await sql`UPDATE audit_entries SET seq = 99 WHERE "lotId" = ${f.lotId} AND seq = 2`;
      await sql`UPDATE audit_entries SET seq = 2 WHERE "lotId" = ${f.lotId} AND seq = 3`;
      await sql`UPDATE audit_entries SET seq = 3 WHERE "lotId" = ${f.lotId} AND seq = 99`;
      await expectTampered(f, 2);
    });
    it('detects a changed lots.chainHead', async () => {
      const f = await story();
      await sql`UPDATE lots SET "chainHead" = ${'c'.repeat(64)} WHERE id = ${f.lotId}`;
      await expectTampered(f, 6);
    });
    it('detects a changed receipt head', async () => {
      const f = await story();
      await sql`UPDATE receipts SET "chainHead" = ${'d'.repeat(64)} WHERE "lotId" = ${f.lotId}`;
      await expectTampered(f, 6);
    });
    it('detects a changed lots.bidCount', async () => {
      const f = await story();
      await sql`UPDATE lots SET "bidCount" = 2 WHERE id = ${f.lotId}`;
      await expectTampered(f, 4);
    });
    it('detects a whole chain rebuilt without the secret, even with a matching lots.chainHead', async () => {
      const f = await story();
      const rows = await t.prisma.auditEntry.findMany({ where: { lotId: f.lotId }, orderBy: { seq: 'asc' } });
      let prev = 'GENESIS';
      for (const r of rows) {
        const payload = r.seq === 2 ? { ...(r.payload as object), amountCents: 1 } : r.payload;
        const hash = computeHash('guessed-secret', { lotId: f.lotId, seq: r.seq, type: r.type, payload, prevHash: prev, createdAt: r.createdAt });
        await t.prisma.auditEntry.update({ where: { id: r.id }, data: { payload: payload as object, prevHash: prev, hash } });
        prev = hash;
      }
      await t.prisma.lot.update({ where: { id: f.lotId }, data: { chainHead: prev } });
      expect(cfg().auditSecret).not.toBe('guessed-secret');
      await expectTampered(f, 1);
    });
  });

  describe('divergence between the bids table and the chain (BR-AUD-03)', () => {
    const expectTampered = async (f: LotFixture, firstBrokenSeq: number) => {
      const v = await view(f.lotId);
      expect(v.status).toBe('TAMPERED');
      expect(v.firstBrokenSeq).toBe(firstBrokenSeq);
    };
    it('detects a bid amount changed in bids', async () => {
      const f = await story();
      await sql`UPDATE bids SET "amountCents" = 1 WHERE id = ${f.bids[1].id}`;
      await expectTampered(f, 2);
    });
    it('detects a bidder changed in bids', async () => {
      const f = await story();
      await sql`UPDATE bids SET "bidderId" = ${f.bidders[1].user.id} WHERE id = ${f.bids[2].id}`;
      await expectTampered(f, 4);
    });
    it('detects a time changed in bids', async () => {
      const f = await story();
      await sql`UPDATE bids SET "createdAt" = "createdAt" - interval '5 minutes' WHERE id = ${f.bids[0].id}`;
      await expectTampered(f, 1);
    });
    it('detects a bid seq changed in bids', async () => {
      const f = await story();
      await sql`UPDATE bids SET seq = 9 WHERE id = ${f.bids[2].id}`;
      await expectTampered(f, 4);
    });
    it('detects a bid deleted from bids', async () => {
      const f = await story();
      await sql`DELETE FROM bids WHERE id = ${f.bids[1].id}`;
      await expectTampered(f, 2);
    });
    it('detects a bid inserted into bids', async () => {
      const f = await story();
      await sql`INSERT INTO bids (id, "lotId", seq, "bidderId", "amountCents", "createdAt")
        VALUES (gen_random_uuid()::text, ${f.lotId}, 4, ${f.bidders[0].user.id}, 9000, now())`;
      await expectTampered(f, 6);
    });
  });

  describe('privacy (BR-PRIV-01, BR-PRIV-02)', () => {
    it('exposes only pseudonyms: no e-mail, bidder display name or user id in the response', async () => {
      const f = await story();
      const res = await t.http().get(`/api/lots/${f.lotId}/audit`).expect(200);
      const json = JSON.stringify(res.body);
      for (const u of [...f.bidders, f.seller]) {
        expect(json).not.toContain(u.email);
        expect(json).not.toContain(u.user.id);
      }
      for (const b of f.bidders) expect(json).not.toContain(`"${b.user.displayName}"`);
      const bidRows = (res.body as AuditView).entries.filter((e) => e.type === 'BID');
      for (const row of bidRows) expect(row.pseudonym).toMatch(/^[0-9A-F]{4}$/);
    });
    it('tampered views do not leak identities either', async () => {
      const f = await story();
      await sql`UPDATE audit_entries SET payload = jsonb_set(payload, '{bidderId}', to_jsonb(${f.bidders[1].user.id}::text)) WHERE "lotId" = ${f.lotId} AND seq = 1`;
      const json = JSON.stringify((await t.http().get(`/api/lots/${f.lotId}/audit`).expect(200)).body);
      expect(json).not.toContain(f.bidders[1].user.id);
      expect(json).not.toContain(f.bidders[1].email);
    });
    it('uses a pseudonym that is stable within a lot and different across lots', async () => {
      const a = await story();
      const b = await story({ reuse: { seller: a.seller, bidders: a.bidders } });
      const va = await view(a.lotId);
      const vb = await view(b.lotId);
      const bidsA = va.entries.filter((e) => e.type === 'BID');
      const bidsB = vb.entries.filter((e) => e.type === 'BID');
      // bidder 0 placed audit seq 1 and 4, bidder 1 placed seq 2
      expect(bidsA[0].pseudonym).toBe(bidsA[2].pseudonym);
      expect(bidsA[0].pseudonym).not.toBe(bidsA[1].pseudonym);
      expect(bidsA[0].pseudonym).toBe(pseudonymFor(a.lotId, a.bidders[0].user.id));
      expect(bidsB[0].pseudonym).toBe(bidsB[2].pseudonym);
      expect(bidsB[0].pseudonym).not.toBe(bidsA[0].pseudonym);
      expect(bidsB[1].pseudonym).not.toBe(bidsA[1].pseudonym);
      // the closing shows the winner by the same pseudonym
      expect(va.entries[4].pseudonym).toBe(bidsA[0].pseudonym);
    });
  });
});
