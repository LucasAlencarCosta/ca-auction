import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useWallet } from '@/domains/payments';
import { Money } from '../ui';

/** Available balance in the header. Renders nothing until the wallet is loaded. */
export function BalanceChip() {
  const { t } = useTranslation();
  const wallet = useWallet();
  if (!wallet.data) return null;
  return (
    <Link to="/wallet" className="balance-chip" data-testid="layout-balance" aria-label={t('wallet.available')}>
      {t('wallet.available')}
      <b>
        <Money cents={wallet.data.availableCents} data-testid="layout-balance-value" />
      </b>
    </Link>
  );
}
