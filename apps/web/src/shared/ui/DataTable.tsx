import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';
import { Skeleton } from './Skeleton';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T, index: number) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  /** Rows of skeleton shown while loading. */
  loadingRows?: number;
  /** Shown when there are no rows; defaults to the translated "Nothing to show here". */
  empty?: ReactNode;
  /** Extra class per row, e.g. 'me' or 'bad' (design classes). */
  rowClassName?: (row: T) => string | undefined;
  rowTestId?: (row: T) => string | undefined;
  caption?: ReactNode;
  'data-testid'?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  loadingRows = 3,
  empty,
  rowClassName,
  rowTestId,
  caption,
  'data-testid': testId,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  return (
    <div className="table-wrap">
      <table className="t" data-testid={testId} aria-busy={loading || undefined}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={cx(c.align === 'right' && 'num', c.className)} scope="col">
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: loadingRows }, (_, i) => (
              <tr key={`sk-${i}`}>
                {columns.map((c) => (
                  <td key={c.key}>
                    <Skeleton height={14} />
                  </td>
                ))}
              </tr>
            ))}
          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="muted" data-testid={testId ? `${testId}-empty` : undefined}>
                {empty ?? t('table.empty')}
              </td>
            </tr>
          )}
          {!loading &&
            rows.map((row, index) => (
              <tr key={rowKey(row)} className={rowClassName?.(row)} data-testid={rowTestId?.(row)}>
                {columns.map((c) => (
                  <td key={c.key} className={cx(c.align === 'right' && 'num', c.className)}>
                    {c.render(row, index)}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
