import { useTranslation } from 'react-i18next';

/** Explains what "committed" means (BR-WALLET-03/04/05). */
export function CommittedExplainer() {
  const { t } = useTranslation('payments');
  return (
    <aside className="panel beige wallet-explainer" aria-labelledby="payments-committed-title" data-testid="payments-explainer">
      <h3 id="payments-committed-title">{t('committed.title')}</h3>
      <p className="muted mt8">{t('committed.leading')}</p>
      <p className="muted mt8">{t('committed.outbid')}</p>
      <p className="muted mt8">{t('committed.full')}</p>
    </aside>
  );
}
