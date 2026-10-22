import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RULES } from '@leiloes/shared';
import { PageShell } from '@/shared/layout';
import { Pagination, Tabs } from '@/shared/ui';
import { useMyBids, useMyBidsLiveRefresh, useMyBidsTotal, type MyBidsTab } from '../api/myBidsQueries';
import { MyBidsList } from '../components/my-bids';
import '../components/my-bids/myBids.css';

const TABS: MyBidsTab[] = ['participating', 'history'];

/** /my-bids (permission bids.view_own, enforced by the router): lots the user bid on, running and finished (F09, UC16). */
export default function MyBidsPage() {
  const { t } = useTranslation('auctions');
  const [params, setParams] = useSearchParams();
  const tab: MyBidsTab = params.get('tab') === 'history' ? 'history' : 'participating';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  useMyBidsLiveRefresh(); // outbid / wallet events refetch the lists right away
  const list = useMyBids(tab, page);
  const otherTab = tab === 'participating' ? 'history' : 'participating';
  const otherTotal = useMyBidsTotal(otherTab);
  const totals: Record<MyBidsTab, number | undefined> = {
    participating: tab === 'participating' ? list.data?.total : otherTotal,
    history: tab === 'history' ? list.data?.total : otherTotal,
  };

  const select = (next: MyBidsTab) => setParams(next === 'participating' ? {} : { tab: next });
  const goToPage = (next: number) => setParams({ ...(tab === 'history' ? { tab } : {}), ...(next > 1 ? { page: String(next) } : {}) });

  return (
    <PageShell>
      <div className="wrap" data-testid="page-my-bids">
        <div className="my-bids-head">
          <div className="label">{t('myBids.title')}</div>
          <h1 className="mt8">{t('myBids.heading')}</h1>
        </div>
        <Tabs<MyBidsTab>
          className="mt24"
          aria-label={t('myBids.tabsLabel')}
          value={tab}
          onChange={select}
          data-testid="auctions-my-bids-tabs"
          items={TABS.map((id) => ({ id, label: t(`myBids.tabs.${id}`), count: totals[id], 'data-testid': `auctions-my-bids-tab-${id}` }))}
        />
        <div className="my-bids-section-gap" data-testid="auctions-my-bids-panel" data-tab={tab}>
          <MyBidsList
            tab={tab}
            items={list.data?.items}
            loading={list.isPending}
            error={list.error}
            onRetry={() => void list.refetch()}
          />
          <Pagination
            page={list.data?.page ?? page}
            total={list.data?.total ?? 0}
            pageSize={list.data?.pageSize ?? RULES.PAGE_SIZE}
            onChange={goToPage}
            data-testid="auctions-my-bids-pagination"
          />
        </div>
      </div>
    </PageShell>
  );
}
