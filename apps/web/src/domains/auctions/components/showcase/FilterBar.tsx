import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Input, MoneyInput, Select } from '@/shared/ui';
import { ENDS_WITHIN_OPTIONS, hasActiveFilters, type ShowcaseFilters } from './showcaseParams';

export const FILTER_DEBOUNCE_MS = 400;

export interface FilterBarProps {
  values: ShowcaseFilters;
  /** "Time left" only makes sense for live lots. */
  showEndsWithin: boolean;
  onChange: (patch: Partial<ShowcaseFilters>) => void;
  onClear: () => void;
}

/** Optional O1 filters: text search (debounced), minimum/maximum price and "ends within". */
export function FilterBar({ values, showEndsWithin, onChange, onClear }: FilterBarProps) {
  const { t } = useTranslation('auctions');
  const [q, setQ] = useState(values.q);
  const [min, setMin] = useState(values.minCents);
  const [max, setMax] = useState(values.maxCents);
  const [resetKey, setResetKey] = useState(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // follow the URL when it changes from outside (back button, clear, shared link)
  useEffect(() => setQ(values.q), [values.q]);
  useEffect(() => setMin(values.minCents), [values.minCents]);
  useEffect(() => setMax(values.maxCents), [values.maxCents]);

  // debounce typing before touching the URL (and the API)
  useEffect(() => {
    if (q.trim() === values.q.trim() && min === values.minCents && max === values.maxCents) return;
    const id = setTimeout(() => onChangeRef.current({ q, minCents: min, maxCents: max }), FILTER_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [q, min, max, values.q, values.minCents, values.maxCents]);

  const active = hasActiveFilters(values) || !!q.trim() || min !== null || max !== null;

  return (
    <form className="filter-bar" role="search" aria-label={t('showcase.filters.label')} onSubmit={(e) => e.preventDefault()} data-testid="auctions-showcase-filters">
      <div className="filter-field filter-search">
        <label className="sr-only" htmlFor="showcase-q">
          {t('showcase.filters.searchLabel')}
        </label>
        <Input
          id="showcase-q"
          type="search"
          value={q}
          maxLength={100}
          placeholder={t('showcase.filters.searchPlaceholder')}
          onChange={(e) => setQ(e.target.value)}
          data-testid="auctions-showcase-search"
        />
      </div>
      <div className="filter-field">
        <label className="sr-only" htmlFor="showcase-min">
          {t('showcase.filters.minPrice')}
        </label>
        <MoneyInput
          key={`min-${resetKey}`}
          id="showcase-min"
          valueCents={min}
          onChangeCents={setMin}
          placeholder={t('showcase.filters.minPrice')}
          data-testid="auctions-showcase-min"
        />
      </div>
      <div className="filter-field">
        <label className="sr-only" htmlFor="showcase-max">
          {t('showcase.filters.maxPrice')}
        </label>
        <MoneyInput
          key={`max-${resetKey}`}
          id="showcase-max"
          valueCents={max}
          onChangeCents={setMax}
          placeholder={t('showcase.filters.maxPrice')}
          data-testid="auctions-showcase-max"
        />
      </div>
      {showEndsWithin && (
        <div className="filter-field">
          <label className="sr-only" htmlFor="showcase-within">
            {t('showcase.filters.endsWithin')}
          </label>
          <Select
            id="showcase-within"
            value={values.endsWithinMin ?? ''}
            onChange={(e) => onChange({ endsWithinMin: e.target.value ? Number(e.target.value) : null })}
            data-testid="auctions-showcase-within"
          >
            <option value="">{t('showcase.filters.endsWithinAny')}</option>
            {ENDS_WITHIN_OPTIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {t(`showcase.filters.within.m${minutes}`)}
              </option>
            ))}
          </Select>
        </div>
      )}
      {active && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ('');
            setMin(null);
            setMax(null);
            setResetKey((k) => k + 1);
            onClear();
          }}
          data-testid="auctions-showcase-clear"
        >
          {t('showcase.filters.clear')}
        </Button>
      )}
    </form>
  );
}
