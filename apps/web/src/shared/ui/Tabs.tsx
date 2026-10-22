import type { ReactNode } from 'react';
import { cx } from '../lib/cx';

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  /** Optional counter shown next to the label. */
  count?: number;
  'data-testid'?: string;
}

export interface TabsProps<T extends string = string> {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** Accessible name of the tab list (already translated). */
  'aria-label'?: string;
  className?: string;
  'data-testid'?: string;
}

export function Tabs<T extends string = string>({ items, value, onChange, className, 'aria-label': ariaLabel, 'data-testid': testId }: TabsProps<T>) {
  return (
    <div className={cx('tabs', className)} role="tablist" aria-label={ariaLabel} data-testid={testId}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === value}
          className={cx(item.id === value && 'on')}
          onClick={() => onChange(item.id)}
          data-testid={item['data-testid']}
        >
          {item.label}
          {item.count !== undefined && <span className="muted"> ({item.count})</span>}
        </button>
      ))}
    </div>
  );
}
