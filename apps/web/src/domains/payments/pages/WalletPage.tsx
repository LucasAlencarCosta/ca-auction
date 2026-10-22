import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';
import { translateError } from '@/shared/i18n';
import { Banner, Button } from '@/shared/ui';
import { useWallet } from '../api/useWallet';
import { useWalletEntries } from '../api/useWalletEntries';
import { CommittedExplainer } from '../components/CommittedExplainer';
import { DepositForm } from '../components/DepositForm';
import { LedgerTable } from '../components/LedgerTable';
import { WalletSummary } from '../components/WalletSummary';

/** /wallet (F02, UC04, UC05): balances, simulated deposit, explanation of "committed" and the ledger. */
export default function WalletPage() {
  const { t } = useTranslation('payments');
  const [page, setPage] = useState(1);
  const wallet = useWallet();
  const entries = useWalletEntries(page);

  return (
    <PageShell>
      <div className="wrap" data-testid="page-wallet">
        <div style={{ paddingTop: 36 }}>
          <div className="label">{t('wallet.label')}</div>
          <h1 className="mt8">{t('wallet.heading')}</h1>
        </div>

        <div className="mt24">
          {wallet.isError ? (
            <Banner
              tone="bad"
              data-testid="payments-wallet-error"
              action={
                <Button size="sm" variant="outline" onClick={() => void wallet.refetch()} data-testid="payments-wallet-retry">
                  {t('common:buttons.retry')}
                </Button>
              }
            >
              {translateError(t, wallet.error)}
            </Banner>
          ) : (
            <WalletSummary wallet={wallet.data} />
          )}
        </div>

        <div className="wallet-layout mt24">
          <DepositForm />
          <CommittedExplainer />
        </div>

        <section className="section" style={{ marginTop: 36 }} aria-labelledby="payments-ledger-title">
          <div className="section-head">
            <h2 id="payments-ledger-title" className="label">
              {t('ledger.title')}
            </h2>
          </div>
          {entries.isError && !entries.data ? (
            <Banner
              tone="bad"
              data-testid="payments-ledger-error"
              action={
                <Button size="sm" variant="outline" onClick={() => void entries.refetch()} data-testid="payments-ledger-retry">
                  {t('common:buttons.retry')}
                </Button>
              }
            >
              {translateError(t, entries.error)}
            </Banner>
          ) : (
            <LedgerTable entries={entries.data} loading={entries.isPending} onPageChange={setPage} />
          )}
        </section>
      </div>
    </PageShell>
  );
}
