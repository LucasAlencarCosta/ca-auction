import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';
import { ButtonLink, EmptyState } from '@/shared/ui';

export interface MissingDraftProps {
  /** Which part of the wizard state is missing: the item (go to the search) or the conditions (go to the form). */
  missing: 'item' | 'conditions';
  /** Test id of the page root, so the page keeps its identity. */
  rootTestId: string;
}

/** Shown when a wizard step is opened directly, without the previous step done (e.g. a reload in another tab). */
export function MissingDraft({ missing, rootTestId }: MissingDraftProps) {
  const { t } = useTranslation('auctions');
  return (
    <PageShell>
      <div className="wrap" data-testid={rootTestId}>
        <div className="mt48">
          <EmptyState
            title={t(`newLot.missing.${missing}.title`)}
            description={t(`newLot.missing.${missing}.text`)}
            action={
              <ButtonLink to={missing === 'item' ? '/seller/items' : '/seller/lots/new'} data-testid="auctions-new-lot-missing-action">
                {t(`newLot.missing.${missing}.action`)}
              </ButtonLink>
            }
            data-testid="auctions-new-lot-missing"
          />
        </div>
      </div>
    </PageShell>
  );
}
