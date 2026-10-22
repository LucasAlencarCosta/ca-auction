import { useTranslation } from 'react-i18next';

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  /** Total number of pages, or derive it from total + pageSize. */
  pageCount?: number;
  total?: number;
  pageSize?: number;
  onChange: (page: number) => void;
  'data-testid'?: string;
}

/** Page numbers to display with ellipsis gaps (null) around the current page. */
export function pageWindow(page: number, pageCount: number): Array<number | null> {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out: Array<number | null> = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1]! > 1) out.push(null);
    out.push(p);
  });
  return out;
}

export function Pagination({ page, pageCount, total, pageSize, onChange, 'data-testid': testId = 'pagination' }: PaginationProps) {
  const { t } = useTranslation();
  const count = pageCount ?? Math.max(1, Math.ceil((total ?? 0) / (pageSize ?? 1)));
  if (count <= 1) return null;
  return (
    <nav className="pagination" aria-label={t('a11y.pagination')} data-testid={testId}>
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label={t('pagination.previous')} data-testid={`${testId}-prev`}>
        ‹
      </button>
      {pageWindow(page, count).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-current={p === page ? 'page' : undefined}
            aria-label={t('a11y.page', { page: p })}
            onClick={() => onChange(p)}
            data-testid={`${testId}-page-${p}`}
          >
            {p}
          </button>
        ),
      )}
      <button type="button" disabled={page >= count} onClick={() => onChange(page + 1)} aria-label={t('pagination.next')} data-testid={`${testId}-next`}>
        ›
      </button>
    </nav>
  );
}
