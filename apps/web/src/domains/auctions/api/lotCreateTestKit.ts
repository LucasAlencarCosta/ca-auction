import type { CatalogItem } from '@leiloes/shared';
import { makeItem } from '@/domains/catalog/testItems';
import { NEW_LOT_DRAFT_KEY } from './lotCreateDraft';
import { toLocalDateInput, toLocalTimeInput, type LotConditions } from './lotCreateTime';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Test helper: moment `deltaMs` from now as the pair of strings the form inputs hold. */
export function localInputs(deltaMs: number, base: number = Date.now()): { date: string; time: string } {
  const at = base + deltaMs;
  return { date: toLocalDateInput(at), time: toLocalTimeInput(at) };
}

/** Valid conditions: scheduled for tomorrow, lasting 1 hour. */
export function makeConditions(over: Partial<LotConditions> = {}): LotConditions {
  const base = Date.now();
  const start = localInputs(DAY, base);
  const end = localInputs(DAY + HOUR, base);
  return {
    startingBidCents: 60_000,
    minIncrementCents: 5_000,
    startMode: 'SCHEDULED',
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    description: '',
    ...over,
  };
}

/** Test helper: seeds the sessionStorage wizard draft. */
export function seedDraft(draft: { item?: CatalogItem | null; conditions?: LotConditions | null }): void {
  sessionStorage.setItem(NEW_LOT_DRAFT_KEY, JSON.stringify({ item: draft.item === undefined ? makeItem() : draft.item, conditions: draft.conditions ?? null }));
}

export { DAY, HOUR };
