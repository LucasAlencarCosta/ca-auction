import { useTranslation } from 'react-i18next';
import type { Wallet } from '@leiloes/shared';
import { Money, Skeleton, StatCard } from '@/shared/ui';
import './wallet.css';

export interface WalletSummaryProps {
  /** Undefined while loading. */
  wallet?: Wallet;
}

/** Total / committed / available balances. Available = total - committed (BR-WALLET-01). */
export function WalletSummary({ wallet }: WalletSummaryProps) {
  const { t } = useTranslation('payments');
  const value = (cents: number | undefined, testId: string) =>
    cents === undefined ? <Skeleton height={34} width="60%" data-testid={`${testId}-skeleton`} /> : <Money cents={cents} data-testid={`${testId}-value`} />;
  const available = wallet ? wallet.totalCents - wallet.committedCents : undefined;
  return (
    <div className="cards3" aria-busy={!wallet || undefined} data-testid="payments-summary">
      <StatCard tone="dark" label={t('summary.total')} value={value(wallet?.totalCents, 'payments-total')} data-testid="payments-total" />
      <StatCard label={t('summary.committed')} value={value(wallet?.committedCents, 'payments-committed')} hint={t('summary.committedHint')} data-testid="payments-committed" />
      <StatCard label={t('summary.available')} value={value(available, 'payments-available')} hint={t('summary.availableHint')} data-testid="payments-available" />
    </div>
  );
}
