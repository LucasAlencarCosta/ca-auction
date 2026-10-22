# Audit integrity: the per-lot HMAC hash chain

Rules: BR-AUD-01..08, BR-PRIV-01/02, BR-SETTLE-06, UC18, UC19. Code: `apps/api/src/domains/audit` (pure logic in `domain/chain.ts`). Decision record: [ADR-003](adr/ADR-003-hmac-hash-chain.md).

Anyone, without signing in, can open a lot's audit page (`GET /api/lots/:id/audit`) and see every bid, every extension, the cancellation or the closing, plus a badge **Intact** or **Tampered**. The badge is recomputed from the database on **every request**; nothing about the verdict is stored. If someone edits the database directly, the badge changes and the page says from which sequence number the history stops being trustworthy.

## 1. The technique

Each lot has its own chain of facts in `audit_entries`. Every row stores the hash of the previous row, and its own hash is an **HMAC-SHA256 keyed with a secret that is not in the database** (`AUDIT_SECRET`, environment variable).

```mermaid
flowchart LR
  G["GENESIS"] --> E1
  subgraph E1["seq 1: BID"]
    H1["hash1 = HMAC(secret, canonical{lotId, seq 1, type, payload, prevHash GENESIS, createdAt})"]
  end
  E1 --> E2
  subgraph E2["seq 2: BID"]
    H2["hash2 = HMAC(secret, canonical{... prevHash hash1 ...})"]
  end
  E2 --> E3
  subgraph E3["seq 3: EXTENSION"]
    H3["hash3 = HMAC(...prevHash hash2...)"]
  end
  E3 --> E4
  subgraph E4["seq 4: CLOSED"]
    H4["hash4 = HMAC(...prevHash hash3...)"]
  end
  H4 -. "anchor" .-> LH["lots.chainHead"]
  H4 -. "anchor" .-> RH["receipts.chainHead"]
  E4 -. "BID entries must match" .-> BIDS["bids table + lots.bidCount"]
```

### What is hashed

For every entry, the HMAC input is the **canonical JSON** (keys sorted alphabetically at every level, no whitespace, `undefined` dropped) of:

```json
{"createdAt":"2030-01-01T12:01:00.000Z","lotId":"<lot id>","payload":{"amountCents":1000,"at":"2030-01-01T12:01:00.000Z","bidId":"<bid id>","bidderId":"<user id>"},"prevHash":"GENESIS","seq":1,"type":"BID"}
```

- Canonical JSON makes the hash independent of PostgreSQL `jsonb` key ordering.
- `seq` and `prevHash` are inside the hash: moving, removing or inserting an entry breaks the link.
- `createdAt` is inside the hash: changing the time breaks it.
- The first entry of a lot uses `prevHash = "GENESIS"`.
- The secret is never stored with the data. Without it, an attacker with write access to the database cannot compute valid hashes.

### Event types and payloads (BR-AUD-07)

| `type` | Appended by | Payload (immutable copy of the fact) |
|---|---|---|
| `BID` | `BiddingService`, inside the bid transaction | `{ bidId, bidderId, amountCents, at }` |
| `EXTENSION` | `BiddingService`, right after the BID that moved the end | `{ endsAt, extendedMs, addedMs, at }` |
| `CANCELLED` | `LotsService.cancel` | `{ at }` |
| `CLOSED` | `SettlementService.closeLot` | `{ outcome: 'SOLD' \| 'UNSOLD', winnerId, finalCents, at }` |

`AuditService.append(tx, lotId, type, payload, at)` runs **inside the caller's transaction while the caller holds the lot row lock**, so `seq` has no race; it updates `lots.chainHead` in the same transaction. A rolled-back bid leaves no audit entry.

### External anchors (BR-AUD-04: removing the last entries is detected)

A pure hash chain cannot notice that its tail was cut: the remaining prefix is still valid. Therefore the final state is also tied to values stored **outside** the chain table:

| Anchor | Where | Set when |
|---|---|---|
| `lots.chainHead` | `lots` | every append |
| `receipts.chainHead` | `receipts` (and shown on the public receipt as the "history fingerprint") | at settlement: hash of the `CLOSED` entry |
| `lots.bidCount` | `lots` | every accepted bid; must equal the number of `BID` entries |
| the `bids` table | `bids` | every accepted bid; amount, bidder, time and order must agree with the `BID` entries |

## 2. Verification algorithm

`AuditService.verify` / `getAuditView` load the lot, its chain and its bids in **one `RepeatableRead` snapshot** (a bid placed during the read must not look like tampering), then `checkChain(secret, ...)` (pure function) runs:

```mermaid
flowchart TD
  L["Load lot, entries sorted by seq, bids, receipt head"] --> A["For each entry i (expected seq i+1):\nseq equals expected? prevHash equals previous hash?\nrecomputed HMAC equals stored hash?"]
  A --> B["Compare last hash with lots.chainHead and receipts.chainHead"]
  B --> C["Compare lots.bidCount with the number of BID entries"]
  C --> D["Match each BID entry with its row in bids:\nbidId exists, bidder, amount, time, order"]
  D --> E["Every row in bids must be referenced by a BID entry"]
  E --> R["firstBrokenSeq = smallest seq of any problem (null = INTACT)"]
```

| Check | Detects |
|---|---|
| seq == position, `prevHash` == previous hash | gaps (middle removal), insertions, reordering |
| recomputed HMAC == `hash` | altered amount, bidder, time, payload, type; forged hashes; whole chain rebuilt with another secret |
| last hash == `lots.chainHead` / `receipts.chainHead` | removal of the **last** entries; edited heads |
| `lots.bidCount` == number of `BID` entries | removal/insertion of bids with untouched chain heads |
| `bids` vs `BID` payloads | edits made only in `bids`; bids deleted or inserted only in `bids` |

Output (public `AuditView`): `status` (`INTACT` / `TAMPERED`), `firstBrokenSeq` (null when intact), `verifiedAt`, and `entries[]` where each row has `ok: true` while `seq < firstBrokenSeq` and `ok: false` from the break point on (BR-AUD-05). When the problem is "the tail is missing", `firstBrokenSeq` is the **next expected seq**, which may not exist as a row: every visible row stays `ok: true` while `status` is `TAMPERED`. The internal `problems[]` list (with a reason per finding) is available from `AuditService.verify()` and in tests, and is deliberately **not** exposed publicly.

Privacy (BR-PRIV-01/02): the public rows show a 4-character pseudonym computed from the internal id (`pseudonymFor(lotId, userId)`, HMAC with `PSEUDONYM_SECRET`), never names, e-mails or ids, even for a tampered view (tested).

## 3. What each tampering does

Reference lot used below (a closed lot): chain `seq 1 BID(A, 1000)`, `seq 2 BID(B, 1100)`, `seq 3 EXTENSION`, `seq 4 BID(A, 1200)`, `seq 5 CLOSED(SOLD, 1200)`; `bids` has seq 1..3; `lots.bidCount = 3`; `lots.chainHead = receipts.chainHead = hash5`. "Break" is the resulting `firstBrokenSeq`, obtained by running `checkChain` on that lot.

| # | Tampering | Result | Break | Caught by |
|---|---|---|---|---|
| 1 | Change an amount in `bids` only (bid 2) | TAMPERED | 2 | `bids` vs chain: amount differs |
| 2 | Change the amount in the chain payload only | TAMPERED | 2 | HMAC mismatch (and `bids` disagrees) |
| 3 | Change it in both `bids` and the chain | TAMPERED | 2 | HMAC mismatch: the attacker cannot recompute without the secret |
| 4 | Change the bidder of a bid (`bids` only) | TAMPERED | 2 | `bids` vs chain: bidder differs |
| 5 | Change a bid time (`bids.createdAt`) | TAMPERED | 2 | `bids` vs chain: time differs |
| 6 | Change `audit_entries.createdAt` | TAMPERED | 2 | HMAC mismatch (time is hashed) |
| 7 | Delete a middle bid from `bids` and the chain | TAMPERED | 2 | seq gap, broken `prevHash` link, `bidCount` mismatch |
| 8 | Delete the middle entry from the chain only | TAMPERED | 2 | seq gap and link |
| 9 | Delete the middle bid from `bids` only | TAMPERED | 2 | chain bid missing from `bids` |
| 10 | Delete the last bid (seq 4) from `bids` and the chain, leave `lots` alone | TAMPERED | 4 | seq gap/link, `bidCount` mismatch |
| 11 | Delete the `CLOSED` entry (last) | TAMPERED | 5 | last hash differs from `lots.chainHead` and `receipts.chainHead` |
| 12 | Delete `CLOSED` and rewind `lots.chainHead` | TAMPERED | 5 | receipt head still points to the deleted entry |
| 13 | Delete `CLOSED` and rewind `lots.chainHead` **and** `receipts.chainHead` | **not detected** | n/a | see limitation 2 |
| 14 | Insert a forged entry (the attacker cannot compute a valid HMAC) | TAMPERED | the forged seq | HMAC mismatch, link, `bidCount`/`bids` mismatch |
| 15 | Swap the `seq` of two entries | TAMPERED | the lower swapped seq (1) | link and HMAC (seq is hashed) |
| 16 | Edit `lots.chainHead` | TAMPERED | 6 (next expected) | head differs from last hash |
| 17 | Edit `lots.bidCount` | TAMPERED | the seq of the first surplus `BID`, or the next expected seq | count differs from `BID` entries |
| 18 | Edit `receipts.chainHead` | TAMPERED | 6 (next expected) | head differs from last hash |
| 19 | Rebuild the whole chain with another secret | TAMPERED | 1 | every HMAC differs |
| 20 | Live lot: delete last bid and its entry, leave counters | TAMPERED | the removed seq | `lots.chainHead` and `bidCount` mismatch |
| 21 | Live lot: delete last bid and entry **and** rewind `lots.chainHead` and `lots.bidCount` | **not detected** | n/a | see limitation 2 |

Automated coverage for these cases: `audit/__tests__/audit.spec.ts` (33 integration tests, direct writes through Prisma) and `chain.spec.ts` (16 pure tests); the Playwright tampering helpers (`e2e/support/db.ts`) cover UC18 against the real stack.

## 4. SQL tamper recipes for evaluators

Connect to the database the API uses (development: `psql postgresql://lucascosta@localhost:5432/leiloes`; E2E: `leiloes_e2e`). Table names `lots`, `bids`, `audit_entries`, `receipts`; columns are camelCase and must be quoted. Replace `<LOT>` by the lot id (the URL of the lot page, `/lots/<LOT>`), `<BID_ID>` by a bid id.

**Look first, note the original values** (you will want to restore them):

```sql
SELECT id, title, "bidCount", "currentBidCents", left("chainHead", 12) AS head FROM lots ORDER BY "createdAt" DESC;
SELECT seq, type, payload->>'amountCents' AS amount, payload->>'bidId' AS bid_id, left(hash, 12) AS hash FROM audit_entries WHERE "lotId" = '<LOT>' ORDER BY seq;
SELECT id, seq, "bidderId", "amountCents", "createdAt" FROM bids WHERE "lotId" = '<LOT>' ORDER BY seq;
```

Then open `/lots/<LOT>/audit` (the badge is recomputed on each load) after each recipe. To undo, reverse the change or reseed (`POST /api/test/reset` in test mode).

**R1. Raise a bid amount in the bids table (BR-AUD-03: value).**
```sql
UPDATE bids SET "amountCents" = "amountCents" + 500 WHERE "lotId" = '<LOT>' AND seq = 2;
-- undo: UPDATE bids SET "amountCents" = "amountCents" - 500 WHERE "lotId" = '<LOT>' AND seq = 2;
```
Expected: Tampered; the break is the chain entry of that bid.

**R2. Edit the amount in the chain too, trying to cover the tracks.**
```sql
UPDATE bids SET "amountCents" = 999999 WHERE "lotId" = '<LOT>' AND seq = 2;
UPDATE audit_entries SET payload = jsonb_set(payload, '{amountCents}', '999999')
 WHERE "lotId" = '<LOT>' AND type = 'BID' AND payload->>'bidId' = '<BID_ID>';
```
Expected: still Tampered (hash mismatch): the attacker cannot recompute the HMAC.

**R3. Change the author (BR-AUD-03: author).**
```sql
UPDATE bids SET "bidderId" = (SELECT id FROM "User" WHERE email = '<OTHER_USER_EMAIL>') WHERE id = '<BID_ID>';
```

**R4. Change the time.**
```sql
UPDATE bids SET "createdAt" = "createdAt" - interval '1 hour' WHERE id = '<BID_ID>';
-- variant that edits the chain: UPDATE audit_entries SET "createdAt" = "createdAt" - interval '1 hour' WHERE "lotId" = '<LOT>' AND seq = 2;
```

**R5. Remove a bid from the middle (bids and chain).**
```sql
BEGIN;
DELETE FROM audit_entries WHERE "lotId" = '<LOT>' AND type = 'BID' AND payload->>'bidId' = '<BID_ID>';
DELETE FROM bids WHERE id = '<BID_ID>';
COMMIT;
```
Expected: Tampered at that bid's seq (gap in the sequence and broken link).

**R6. Remove the last bid of a live lot (BR-AUD-04).** Use the bid with the highest seq.
```sql
BEGIN;
DELETE FROM audit_entries WHERE "lotId" = '<LOT>' AND type = 'BID' AND payload->>'bidId' = '<LAST_BID_ID>';
DELETE FROM bids WHERE id = '<LAST_BID_ID>';
COMMIT;
```
Expected: Tampered at the removed seq, because `lots.chainHead` and `lots.bidCount` still describe the longer history. This works even though the remaining prefix of the chain is internally valid.

**R7. Try to hide a removed tail by rewinding the anchors.** On a **closed** lot the tail is the `CLOSED` entry:
```sql
BEGIN;
DELETE FROM audit_entries WHERE "lotId" = '<LOT>' AND type = 'CLOSED';
UPDATE lots SET "chainHead" = (SELECT hash FROM audit_entries WHERE "lotId" = '<LOT>' ORDER BY seq DESC LIMIT 1) WHERE id = '<LOT>';
COMMIT;
```
Expected: still Tampered, because `receipts.chainHead` (also printed on the public receipt) points to the deleted entry. Adding `UPDATE receipts SET "chainHead" = (same subquery) WHERE "lotId" = '<LOT>'` as well defeats the check, and so does rewinding `lots."bidCount"` together with `lots."chainHead"` after R6 on a **live** lot (no receipt yet): both are limitation 2.

**R8. Insert a forged bid.**
```sql
BEGIN;
INSERT INTO bids (id, "lotId", seq, "bidderId", "amountCents", "createdAt")
VALUES ('forged-1', '<LOT>', (SELECT max(seq) + 1 FROM bids WHERE "lotId" = '<LOT>'), '<ANY_USER_ID>', 5000000, (now() AT TIME ZONE 'utc'));
INSERT INTO audit_entries (id, "lotId", seq, type, payload, "prevHash", hash, "createdAt")
VALUES (gen_random_uuid()::text, '<LOT>', (SELECT max(seq) + 1 FROM audit_entries WHERE "lotId" = '<LOT>'), 'BID',
        '{"bidId":"forged-1","bidderId":"<ANY_USER_ID>","amountCents":5000000,"at":"2030-01-01T12:59:00.000Z"}'::jsonb,
        (SELECT hash FROM audit_entries WHERE "lotId" = '<LOT>' ORDER BY seq DESC LIMIT 1), repeat('f', 64), (now() AT TIME ZONE 'utc'));
COMMIT;
```
Expected: Tampered at the forged seq (invalid HMAC; also `bidCount` and the head disagree).

**R9. Reorder two entries.**
```sql
BEGIN;
UPDATE audit_entries SET seq = -1 WHERE "lotId" = '<LOT>' AND seq = 1;
UPDATE audit_entries SET seq = 1  WHERE "lotId" = '<LOT>' AND seq = 2;
UPDATE audit_entries SET seq = 2  WHERE "lotId" = '<LOT>' AND seq = -1;
COMMIT;
```
Expected: Tampered at seq 1.

**R10. Edit the anchors.**
```sql
UPDATE lots SET "chainHead" = repeat('0', 64) WHERE id = '<LOT>';          -- head
UPDATE lots SET "bidCount" = "bidCount" - 1 WHERE id = '<LOT>';            -- counter
UPDATE receipts SET "chainHead" = repeat('0', 64) WHERE "lotId" = '<LOT>'; -- receipt fingerprint
```

## 5. Limitations (what this does not protect)

1. **Whoever holds `AUDIT_SECRET` and database write access can forge a perfectly valid chain** (recompute every hash with `buildEntry`). The design assumes the secret is held by the application process, not by people or systems that administer the database. The protection is against anyone who only has database access (the scenario the evaluators exercise). Mitigations beyond the scope: key in a KMS/HSM, periodic external anchoring.
2. **Consistent truncation of the tail is not detectable by itself.** If the attacker removes the last bid(s) and rewrites every anchor to match (`bids`, `lots.bidCount`, `lots.chainHead`, and for closed lots `receipts.chainHead` plus deleting the `CLOSED` entry), the remaining prefix is a valid chain (no secret is needed to delete). A closed lot with a receipt is protected as long as `receipts.chainHead` is intact; a live lot has no second anchor. The public receipt prints the fingerprint, so anyone who saved it holds an **external** anchor. Mitigation: publish heads externally (periodically or in each realtime event), or give each bidder a signed proof of their bid.
3. **The chain covers the bid history, not every column.** It is not cross-checked against `lots.currentBidCents`, `leaderId`, `outcome`, `winnerId`, `finalCents`, `endsAt`, `receipts.amountCents`, or the wallet ledger. Editing those does not flip the badge. The `CLOSED` payload does record the winner and the final value, so an extension of `checkChain` could compare them.
4. **Verification is recomputed in full on every request** (BR-AUD-02: never a stored verdict). Cost is linear in the number of entries per lot and each call reads three tables; acceptable at auction scale, and the public route sits behind Turnstile (read pass).
5. **Pseudonyms are 4 hex characters** (16 bits). Two bidders in the same lot can, rarely, share a pseudonym.
6. **Time is the server clock**; in `TEST_MODE` the clock is adjustable, which is why test mode must never be enabled in production.
7. **Deleting a whole lot cascades** (`ON DELETE CASCADE` from `lots` to `audit_entries`, `bids`, `receipts`): the lot disappears (404), it is not reported as tampered.
8. The audit view does not depend on the external catalog (BR-AUD-08): it reads only local tables.
