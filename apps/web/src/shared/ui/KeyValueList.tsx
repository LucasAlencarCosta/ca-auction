import type { ReactNode } from 'react';

export interface KeyValueItem {
  label: ReactNode;
  value: ReactNode;
  'data-testid'?: string;
}

export interface KeyValueListProps {
  items: KeyValueItem[];
  className?: string;
  'data-testid'?: string;
}

/** Label/value pairs (`.kv` in the design): receipt details, item attributes... */
export function KeyValueList({ items, className, 'data-testid': testId }: KeyValueListProps) {
  return (
    <dl className={className ? `kv ${className}` : 'kv'} data-testid={testId}>
      {items.map((item, i) => (
        <div key={i} style={{ display: 'contents' }}>
          <dt>{item.label}</dt>
          <dd data-testid={item['data-testid']}>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
