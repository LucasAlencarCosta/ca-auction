import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { RULES } from '@leiloes/shared';
import { ApiClientError } from '@/shared/lib/api';
import { translateError, useLocale } from '@/shared/i18n';
import { apiFieldErrors } from '@/shared/lib/validation';
import { Banner, Button, FormField, Money, MoneyInput, useToast, type FieldError } from '@/shared/ui';
import { parseDepositText, validateDepositAmount } from '../api/depositValidation';
import { useDeposit } from '../api/useDeposit';
import './wallet.css';

/** Quick deposit amounts in cents (R$ 100, 500, 1,000). */
export const QUICK_DEPOSITS_CENTS = [10_000, 50_000, 100_000] as const;

/** Simulated deposit form (F02, BR-WALLET-02): validates on the client, then POST /wallet/deposit with a fresh idempotency key. */
export function DepositForm() {
  const { t } = useTranslation('payments');
  const toast = useToast();
  const deposit = useDeposit();
  const locale = useLocale();
  const [raw, setRaw] = useState('');
  const cents = useMemo(() => parseDepositText(raw, locale), [raw, locale]);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<FieldError | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldKey, setFieldKey] = useState(0); // remounts the money input to clear it after a successful deposit

  // client errors show after the first submit attempt and then follow the typing
  const error = (submitted ? validateDepositAmount(raw, cents) : null) ?? serverError;

  function edit(nextRaw: string) {
    setRaw(nextRaw);
    setServerError(null);
    setFormError(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (deposit.isPending) return; // Enter pressed again while the request is in flight
    setSubmitted(true);
    setServerError(null);
    setFormError(null);
    if (validateDepositAmount(raw, cents) || cents === null) return;
    try {
      await deposit.mutateAsync(cents);
      toast.success(t('deposit.success', { amount: cents }));
      edit('');
      setSubmitted(false);
      setFieldKey((k) => k + 1);
    } catch (err) {
      if (!(err instanceof ApiClientError)) throw err;
      if (err.code === 'DEPOSIT_INVALID_AMOUNT') {
        setServerError('errors.DEPOSIT_INVALID_AMOUNT');
      } else if (err.code === 'VALIDATION_FAILED') {
        // the API only says which field failed (its messages are generic): show our own translated text
        const fields = apiFieldErrors(err.data);
        const otherField = Object.keys(fields).some((name) => name !== 'amountCents');
        if (otherField) setFormError(translateError(t, err));
        else setServerError('errors.DEPOSIT_INVALID_AMOUNT');
      } else {
        setFormError(translateError(t, err));
      }
    }
  }

  return (
    <section className="panel grow" aria-labelledby="payments-deposit-title" data-testid="payments-deposit">
      <h3 id="payments-deposit-title">{t('deposit.title')}</h3>
      <p className="muted mt8">{t('deposit.description')}</p>
      <form onSubmit={onSubmit} noValidate className="deposit-form mt16" data-testid="payments-deposit-form">
        <div className="deposit-row">
          <FormField label={t('deposit.amountLabel')} error={error} hint={t('deposit.hint', { max: RULES.MAX_DEPOSIT_CENTS })} className="grow" data-testid="payments-deposit-field">
            <MoneyInput
              key={fieldKey}
              valueCents={cents}
              onChangeCents={() => undefined /* the text itself is the source of truth: see parseDepositText */}
              onInput={(e) => edit(e.currentTarget.value)}
              placeholder={t('deposit.placeholder')}
              data-testid="payments-deposit-input"
            />
          </FormField>
          <Button type="submit" variant="dark" loading={deposit.isPending} data-testid="payments-deposit-submit">
            {t('deposit.submit')}
          </Button>
        </div>
        <div className="cluster mt16" role="group" aria-label={t('deposit.quickLabel')} data-testid="payments-deposit-quick">
          {QUICK_DEPOSITS_CENTS.map((value) => (
            <button
              key={value}
              type="button"
              className="chip chip-button"
              aria-label={t('deposit.quickAmount', { amount: value })}
              onClick={() => edit((value / 100).toFixed(2))}
              data-testid={`payments-deposit-quick-${value}`}
            >
              + <Money cents={value} />
            </button>
          ))}
        </div>
        {formError && (
          <Banner tone="bad" className="mt16" data-testid="payments-deposit-error">
            {formError}
          </Banner>
        )}
      </form>
    </section>
  );
}
