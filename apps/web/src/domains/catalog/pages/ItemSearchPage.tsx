import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CatalogItem } from '@leiloes/shared';
import { PageShell } from '@/shared/layout';
// The wizard lives in the auctions domain; its public index does not expose the draft/stepper yet, so the page imports them directly.
import { useNewLotDraft } from '@/domains/auctions/api/lotCreateDraft';
import { NewLotSteps } from '@/domains/auctions/components/seller/NewLotSteps';
import { ItemSearchPanel } from '../components/ItemSearchPanel';

/** Step 1 of the new-lot flow (/seller/items): find the item to auction (F03, UC06). */
export default function ItemSearchPage() {
  const { t } = useTranslation('catalog');
  const navigate = useNavigate();
  const { setItem } = useNewLotDraft();

  function choose(item: CatalogItem) {
    setItem(item); // choosing another item restarts the conditions
    navigate('/seller/lots/new');
  }

  return (
    <PageShell>
      <div className="wrap" data-testid="page-item-search">
        <div style={{ paddingTop: 36 }}>
          <div className="label">{t('itemSearch.label')}</div>
          <h1 className="mt8">{t('itemSearch.title')}</h1>
        </div>
        <NewLotSteps current={1} />
        <ItemSearchPanel onChoose={choose} />
      </div>
    </PageShell>
  );
}
