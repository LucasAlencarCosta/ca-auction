import { useTranslation } from 'react-i18next';

const STEPS = ['signUp', 'deposit', 'bid', 'receipt'] as const;

/** "How it works": four steps from the design's home page. */
export function HowItWorks() {
  const { t } = useTranslation('auctions');
  return (
    <section className="section" aria-labelledby="home-how-title" data-testid="auctions-home-how">
      <div className="section-head">
        <h2 className="label home-section-title" id="home-how-title">
          {t('home.how.label')}
        </h2>
      </div>
      <ol className="steps">
        {STEPS.map((step, i) => (
          <li className="step" key={step} data-testid={`auctions-home-step-${step}`}>
            <div className="ico" aria-hidden="true">
              {i + 1}
            </div>
            <b>{t(`home.how.${step}.title`)}</b>
            <p>{t(`home.how.${step}.text`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
