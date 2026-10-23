import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useWallet } from '@/domains/payments';
import { Money } from '../ui';

/**
 * Available balance in the header. While the wallet loads it renders a same-size placeholder so the header does not jump
 * (no layout shift); if the wallet fails to load it renders nothing. The label is visually hidden on small screens (CSS) but stays in the name.
 */
export function BalanceChip() {
  const { t } = useTranslation();
  const wallet = useWallet();
  if (wallet.isError) return null;
  if (!wallet.data) {
    return (
      <span className="balance-chip pending" aria-hidden="true" data-testid="layout-balance-pending">
        <span className="bc-label">{t('wallet.available')}</span>
        <span className="bc-skel" />
      </span>
    );
  }
  return (
    <Link to="/wallet" className="balance-chip" data-testid="layout-balance">
      <span className="bc-label">{t('wallet.available')}</span>
      <b>
        <Money cents={wallet.data.availableCents} data-testid="layout-balance-value" />
      </b>
    </Link>
  );
}
