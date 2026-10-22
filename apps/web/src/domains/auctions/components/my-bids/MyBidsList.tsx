import { useTranslation } from 'react-i18next';
import type { MyBidItem } from '@leiloes/shared';
import { Banner, Button, ButtonLink, EmptyState, Skeleton } from '@/shared/ui';
import { translateError } from '@/shared/i18n';
import { ApiClientError } from '@/shared/lib/api';
import type { MyBidsTab } from '../../api/myBidsQueries';
import { MyBidRow } from './MyBidRow';
import './myBids.css';

export interface MyBidsListProps {
  tab: MyBidsTab;
  items: MyBidItem[] | undefined;
  loading: boolean;
  error: ApiClientError | Error | null;
  onRetry: () => void;
}

/** The list of one tab with its loading, error and empty states. */
export function MyBidsList({ tab, items, loading, error, onRetry }: MyBidsListProps) {
  const { t } = useTranslation('auctions');
  if (loading && !items) {
    return (
      <div aria-busy="true" aria-label={t('common:a11y.loading')} data-testid="auctions-my-bids-loading">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={116} className="mb16" />
        ))}
      </div>
    );
  }
  if (error && !items) {
    return (
      <Banner
        tone="bad"
        data-testid="auctions-my-bids-error"
        action={
          <Button size="sm" variant="outline" onClick={onRetry} data-testid="auctions-my-bids-retry">
            {t('common:buttons.retry')}
          </Button>
        }
      >
        {translateError(t, error instanceof ApiClientError ? error : { code: 'INTERNAL_ERROR' })}
      </Banner>
    );
  }
  if (!items || items.length === 0) {
    return (
      <EmptyState
        title={t(`myBids.empty.${tab}.title`)}
        description={t(`myBids.empty.${tab}.body`)}
        action={
          <ButtonLink to="/auctions" variant="dark" data-testid="auctions-my-bids-browse">
            {t('myBids.empty.browse')}
          </ButtonLink>
        }
        data-testid="auctions-my-bids-empty"
        data-tab={tab}
      />
    );
  }
  return (
    <div data-testid="auctions-my-bids-list" data-tab={tab}>
      {items.map((item) => (
        <MyBidRow key={item.id} item={item} tab={tab} />
      ))}
    </div>
  );
}
