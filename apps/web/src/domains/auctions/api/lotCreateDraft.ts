import { useCallback, useSyncExternalStore } from 'react';
import type { CatalogItem } from '@leiloes/shared';
import type { LotConditions } from './lotCreateTime';

/** Wizard state kept across the three steps (search -> conditions -> review); survives a reload of the tab only. */
export interface NewLotDraft {
  item: CatalogItem | null;
  conditions: LotConditions | null;
}

export const NEW_LOT_DRAFT_KEY = 'leiloes.newLotDraft';
const EMPTY: NewLotDraft = { item: null, conditions: null };

let cache: { raw: string | null; value: NewLotDraft } = { raw: null, value: EMPTY };
const listeners = new Set<() => void>();

function readStorage(): string | null {
  try {
    return sessionStorage.getItem(NEW_LOT_DRAFT_KEY);
  } catch {
    return null;
  }
}

function snapshot(): NewLotDraft {
  const raw = readStorage();
  if (raw === cache.raw) return cache.value;
  let value = EMPTY;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<NewLotDraft>;
      value = { item: parsed.item ?? null, conditions: parsed.conditions ?? null };
    } catch {
      value = EMPTY;
    }
  }
  cache = { raw, value };
  return value;
}

function write(draft: NewLotDraft | null): void {
  try {
    if (draft) sessionStorage.setItem(NEW_LOT_DRAFT_KEY, JSON.stringify(draft));
    else sessionStorage.removeItem(NEW_LOT_DRAFT_KEY);
  } catch {
    /* storage unavailable: the wizard simply restarts on reload */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Reads/writes the new-lot wizard draft (sessionStorage). Choosing a different item resets the conditions. */
export function useNewLotDraft() {
  const draft = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const setItem = useCallback((item: CatalogItem) => write({ item, conditions: null }), []);
  const setConditions = useCallback((conditions: LotConditions) => write({ item: snapshot().item, conditions }), []);
  const clear = useCallback(() => write(null), []);
  return { draft, setItem, setConditions, clear };
}
