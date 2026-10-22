import type { KeyboardEvent, ReactNode } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  'data-testid'?: string;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  'aria-label': string;
  'data-testid'?: string;
}

/** Two-way toggle styled as the design's `.seg` (radio group semantics, arrow keys move the selection). */
export function SegmentedControl<T extends string>({ options, value, onChange, 'aria-label': ariaLabel, 'data-testid': testId }: SegmentedControlProps<T>) {
  const move = (e: KeyboardEvent, index: number) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = options[(index + dir + options.length) % options.length]!;
    onChange(next.value);
  };
  return (
    <div className="seg" role="radiogroup" aria-label={ariaLabel} style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }} data-testid={testId}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <div
            key={o.value}
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className={on ? 'on' : undefined}
            style={{ cursor: 'pointer' }}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter' ? (e.preventDefault(), onChange(o.value)) : move(e, i))}
            data-testid={o['data-testid']}
          >
            {o.label}
          </div>
        );
      })}
    </div>
  );
}
