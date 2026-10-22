import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ItemSummary } from '@/domains/catalog';
import { PageShell } from '@/shared/layout';
import { serverNow, useServerNow } from '@/shared/lib/serverClock';
import type { FieldErrors } from '@/shared/lib/validation';
import { Banner, Button } from '@/shared/ui';
import { useNewLotDraft } from '../api/lotCreateDraft';
import { defaultConditions, type LotConditions } from '../api/lotCreateTime';
import { validateLot } from '../api/lotCreateValidation';
import { LotConditionsForm } from '../components/seller/LotConditionsForm';
import { MissingDraft } from '../components/seller/MissingDraft';
import { NewLotSteps } from '../components/seller/NewLotSteps';

interface NewLotLocationState {
  /** Set by the review page when the server refused the lot (VALIDATION_FAILED). */
  fieldErrors?: FieldErrors;
}

/** Step 2 of the new-lot flow (/seller/lots/new): conditions of the lot (BR-LOT-02/03/04). */
export default function NewLotPage() {
  const { t } = useTranslation('auctions');
  const navigate = useNavigate();
  const location = useLocation();
  const { draft, setConditions } = useNewLotDraft();
  const nowMs = useServerNow(15_000);
  const sent = (location.state as NewLotLocationState | null)?.fieldErrors;

  const [values, setValues] = useState<LotConditions>(() => draft.conditions ?? defaultConditions(serverNow()));
  const [errors, setErrors] = useState<FieldErrors>(sent ?? {});
  const [validate, setValidate] = useState(false); // after the first submit, errors follow the edits
  const [rejectedByServer, setRejectedByServer] = useState(sent !== undefined);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (validate && draft.item) setErrors(validateLot(draft.item, values, serverNow()));
  }, [values, validate, draft.item]);

  if (!draft.item) return <MissingDraft missing="item" rootTestId="page-new-lot" />;
  const item = draft.item;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validateLot(item, values, serverNow());
    setValidate(true);
    setErrors(found);
    setRejectedByServer(false);
    if (Object.keys(found).length > 0) return;
    setConditions(values);
    navigate('/seller/lots/new/review');
  }

  function back() {
    setConditions(values);
    navigate('/seller/items');
  }

  const hasErrors = Object.keys(errors).length > 0;

  return (
    <PageShell>
      <div className="wrap" data-testid="page-new-lot">
        <div style={{ paddingTop: 36 }}>
          <div className="label">{t('newLot.title')}</div>
          <h1 className="mt8">{t('newLot.conditionsTitle')}</h1>
        </div>
        <NewLotSteps current={2} />
        <form onSubmit={onSubmit} noValidate>
          <div className="row mt24" style={{ alignItems: 'flex-start', gap: 40, flexWrap: 'wrap' }}>
            <div style={{ flex: '0 0 280px', maxWidth: '100%' }} data-testid="auctions-new-lot-item">
              <ItemSummary item={item} />
            </div>
            <div style={{ flex: '1 1 340px', minWidth: 0 }}>
              {hasErrors && (
                <Banner tone="bad" className="mb16" data-testid="auctions-new-lot-error">
                  {rejectedByServer ? t('newLot.serverRejected') : t('newLot.fixFields')}
                </Banner>
              )}
              <LotConditionsForm values={values} onChange={setValues} errors={errors} nowMs={nowMs} />
              <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <Button variant="outline" onClick={back} data-testid="auctions-new-lot-back">
                  {t('common:buttons.back')}
                </Button>
                <Button type="submit" data-testid="auctions-new-lot-submit">
                  {t('newLot.submit')}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </PageShell>
  );
}
