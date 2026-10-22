import type { HTMLAttributes } from 'react';
import { useLocale } from '../i18n/useLocale';
import { formatMoney } from '../lib/format';

export interface MoneyProps extends HTMLAttributes<HTMLSpanElement> {
  /** Integer cents, BRL. */
  cents: number;
}

/** Formats money with the active language; exposes `data-cents` for tests. */
export function Money({ cents, ...rest }: MoneyProps) {
  const locale = useLocale();
  return (
    <span data-cents={cents} {...rest}>
      {formatMoney(cents, locale)}
    </span>
  );
}
