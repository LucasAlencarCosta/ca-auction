# ADR-010: Partial unique index for one active lot per item

- Status: Accepted
- Date: 2026-10-22

## Context

The same external item (source + id at the source) must not be in two Scheduled or Live lots at once, not even from different auctioneers (BR-LOT-10). Checking in application code ("does an active lot exist?" then insert) is a classic race: two auctioneers submit at the same moment and both pass the check. The rule must hold with several API instances, and the item must become available again when the lot is cancelled or closed.

## Decision

A **partial unique index** in the migration:

```sql
CREATE UNIQUE INDEX "lots_one_active_per_item" ON "lots" ("source", "sourceItemId")
  WHERE "cancelledAt" IS NULL AND "closedAt" IS NULL;
```

- "Active" = not cancelled and not yet closed by settlement. Cancelling sets `cancelledAt`; settlement sets `closedAt`; either frees the item.
- `LotsService.create` keeps a fast pre-check (`findFirst`) only to return a friendly `LOT_ITEM_ALREADY_AUCTIONED` early; the **index is the guarantee**, and a `P2002` unique violation on insert is mapped to the same error.
- The catalog marks `inActiveLot` using the same predicate.

## Consequences

Positive:

- Check and insert are one atomic statement: correct under any concurrency, any number of instances, no locks or retries.
- The invariant is documented and enforced where the data lives, including for scripts and manual SQL.

Negative:

- Prisma's schema language cannot express partial indexes, so it exists only in the SQL migration (a future `prisma migrate dev` diff may try to drop it; new migrations must be created with `--create-only` and reviewed).
- The predicate uses `closedAt` (set by settlement), not "end time passed": between the end time and the next ticker pass (under a second) an ended-but-unsettled lot still holds the item. Also, a lot is "active" even when scheduled far in the future, by design.

## Alternatives considered

- **Application-level check only:** racy. Rejected.
- **Advisory lock per `(source, sourceItemId)` plus a check:** correct but more code, easy to forget in a new code path.
- **Unique index on all rows (not partial):** would forbid re-auctioning the item ever again.
- **Separate `active_items` table maintained by the application:** a second source of truth to keep in sync.
