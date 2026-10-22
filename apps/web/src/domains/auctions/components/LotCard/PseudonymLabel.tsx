import type { HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';

export interface PseudonymLabelProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** 4-character pseudonym code from the API (BR-PRIV-02). */
  code: string;
}

/** "Bidder 7F3A" / "Licitante 7F3A": the only way a bidder identity is ever shown (BR-PRIV-02). */
export function PseudonymLabel({ code, ...rest }: PseudonymLabelProps) {
  const { t } = useTranslation('auctions');
  return (
    <span data-pseudonym={code} {...rest}>
      {t('bidderPseudonym', { code })}
    </span>
  );
}
