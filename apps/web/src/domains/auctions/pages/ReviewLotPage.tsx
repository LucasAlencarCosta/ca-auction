import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';
import { translateError } from '@/shared/i18n';
import { ApiClientError } from '@/shared/lib/api';
import { serverNow, useServerNow } from '@/shared/lib/serverClock';
import { Banner, Button, useToast } from '@/shared/ui';
import { useCreateLot } from '../api/lotCreate';
import { useNewLotDraft } from '../api/lotCreateDraft';
import { mapServerFieldErrors, toCreateLotInput } from '../api/lotCreateValidation';
import { LotReviewSummary } from '../components/seller/LotReviewSummary';
import { MissingDraft } from '../components/seller/MissingDraft';
import { NewLotSteps } from '../components/seller/NewLotSteps';

/** Errors that mean "this item cannot be auctioned": the only way forward is picking another item (BR-LOT-10, BR-EXT-03). */
const ITEM_ERRORS = new Set(['LOT_ITEM_ALREADY_AUCTIONED', 'ITEM_UNAVAILABLE']);

/** Step 3 of the new-lot flow (/seller/lots/new/review): review, no-edit warning (BR-LOT-09) and publish. */
export default function ReviewLotPage() {
  const { t } = useTranslation('auctions');
  const navigate = useNavigate();
  const toast = useToast();
  const { draft, clear } = useNewLotDraft();
  const nowMs = useServerNow(15_000);
  const create = useCreateLot();
  const [error, setError] = useState<{ code: string; data?: Record<string, unknown> } | null>(null);

  if (!draft.item) return <MissingDraft missing="item" rootTestId="page-review-lot" />;
  if (!draft.conditions) return <MissingDraft missing="conditions" rootTestId="page-review-lot" />;
  const { item, conditions } = draft;
  const itemBlocked = error !== null && ITEM_ERRORS.has(error.code);

  function backToConditions(fieldErrors?: object) {
    navigate('/seller/lots/new', fieldErrors ? { state: { fieldErrors } } : undefined);
  }

  function publish() {
    setError(null);
    const input = toCreateLotInput(item, conditions);
    if (!input) return backToConditions({});
    create.mutate(input, {
      onSuccess: () => {
        toast.success(t('newLot.review.published', { title: item.title }));
        navigate('/seller', { replace: true });
        clear();
      },
      onError: (err) => {
        const apiError = err instanceof ApiClientError ? err : null;
        if (apiError?.code === 'VALIDATION_FAILED') {
          // e.g. the scheduled start passed while the user was reviewing (UC07): back to the form with per-field errors
          return backToConditions(mapServerFieldErrors(apiError.data, conditions, serverNow()));
        }
        // keep code + data (not the translated text) so the message follows a language switch
        setError({ code: apiError?.code ?? 'INTERNAL_ERROR', data: apiError?.data });
      },
    });
  }

  function chooseAnother() {
    clear();
    navigate('/seller/items');
  }

  return (
    <PageShell>
      <div className="wrap" data-testid="page-review-lot">
        <div style={{ paddingTop: 36 }}>
          <div className="label">{t('newLot.title')}</div>
          <h1 className="mt8">{t('newLot.review.title')}</h1>
        </div>
        <NewLotSteps current={3} />
        <div className="row mt24" style={{ alignItems: 'flex-start', gap: 40, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 380px', minWidth: 0 }}>
            <LotReviewSummary item={item} conditions={conditions} nowMs={nowMs} />
          </div>
          <div style={{ flex: '0 1 340px', width: '100%' }}>
            {error && (
              <Banner tone="bad" className="mb16" data-testid="auctions-review-error" data-code={error.code}>
                {translateError(t, error)}
              </Banner>
            )}
            <Banner tone="warn" title={t('newLot.review.warningTitle')} data-testid="auctions-review-warning">
              {t('newLot.review.warningText')}
            </Banner>
            {itemBlocked ? (
              <Button size="lg" block className="mt16" onClick={chooseAnother} data-testid="auctions-review-choose-another">
                {t('newLot.review.chooseAnother')}
              </Button>
            ) : (
              <Button size="lg" block className="mt16" loading={create.isPending} onClick={publish} data-testid="auctions-review-publish">
                {t('newLot.review.publish')}
              </Button>
            )}
            <Button
              variant="outline"
              size="lg"
              block
              className="mt8"
              disabled={create.isPending}
              onClick={() => backToConditions()}
              data-testid="auctions-review-back"
            >
              {t('newLot.review.back')}
            </Button>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
