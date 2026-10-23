import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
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
  /**
   * Id of the element showing the active tab's content (give it `role="tabpanel"`). When set, every tab gets `aria-controls`.
   */
  panelId?: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * WAI-ARIA tabs with automatic activation: Left/Right (wrapping), Home and End move AND select;
 * only the selected tab is in the Tab order (roving tabindex).
 */
export function Tabs<T extends string = string>({ items, value, onChange, className, panelId, 'aria-label': ariaLabel, 'data-testid': testId }: TabsProps<T>) {
  const baseId = useId();
  const refs = useRef(new Map<string, HTMLButtonElement>());

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = items.findIndex((item) => item.id === value);
    if (index < 0) return;
    let next = -1;
    if (event.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    if (next < 0) return;
    event.preventDefault();
    const target = items[next]!;
    onChange(target.id);
    refs.current.get(target.id)?.focus();
  }

  return (
    <div className={cx('tabs', className)} role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown} data-testid={testId}>
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            ref={(node) => {
              if (node) refs.current.set(item.id, node);
              else refs.current.delete(item.id);
            }}
            id={`${baseId}-${item.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            className={cx(selected && 'on')}
            onClick={() => onChange(item.id)}
            data-testid={item['data-testid']}
          >
            {item.label}
            {item.count !== undefined && <span className="muted"> ({item.count})</span>}
          </button>
        );
      })}
    </div>
  );
}
