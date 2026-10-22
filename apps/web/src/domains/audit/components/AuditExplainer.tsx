import { useTranslation } from 'react-i18next';
import './audit.css';

/** Side notes of the audit page: what the verification covers (BR-AUD-03/04) and the privacy note (BR-PRIV-01/02). */
export function AuditExplainer() {
  const { t } = useTranslation('audit');
  return (
    <div className="audit-side" data-testid="audit-explainer">
      <section className="panel beige" aria-labelledby="audit-verified-title">
        <h3 id="audit-verified-title">{t('verified.title')}</h3>
        <ul className="audit-checks">
          <li>{t('verified.values')}</li>
          <li>{t('verified.noRemoval')}</li>
          <li>{t('verified.order')}</li>
          <li>{t('verified.finalState')}</li>
        </ul>
      </section>
      <section className="panel mt16" data-testid="audit-privacy">
        <div className="hint">{t('privacy.title')}</div>
        <p>{t('privacy.text')}</p>
      </section>
    </div>
  );
}
