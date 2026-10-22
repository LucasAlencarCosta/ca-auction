import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { PageShell } from '@/shared/layout';
import { translateError, type TranslatableError } from '@/shared/i18n';
import { Banner, Button } from '@/shared/ui';
import { useShowcase } from '../api/showcase';
import { FeaturedLot, FeaturedLotSkeleton, HowItWorks, LotSection, WelcomeHero, pickFeaturedLot } from '../components/home';

/** Home (F05, US-LOT-17): featured live lot + Live / Scheduled / Recently ended sections, refreshed by polling (BR-PERF-04). */
export default function HomePage() {
  const { t } = useTranslation('auctions');
  const live = useShowcase({ area: 'live' });
  const scheduled = useShowcase({ area: 'scheduled' });
  const ended = useShowcase({ area: 'ended' });

  const refetchAll = useCallback(() => {
    void live.refetch();
    void scheduled.refetch();
    void ended.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.refetch, scheduled.refetch, ended.refetch]);

  const error = live.error ?? scheduled.error ?? ended.error;
  const featured = pickFeaturedLot(live.data?.items);

  return (
    <PageShell>
      <div className="wrap" data-testid="page-home">
        {error && (
          <Banner
            tone="bad"
            className="home-error"
            data-testid="auctions-home-error"
            action={
              <Button size="sm" variant="outline" onClick={refetchAll} data-testid="auctions-home-retry">
                {t('home.retry')}
              </Button>
            }
          >
            {translateError(t, error as TranslatableError)}
          </Banner>
        )}

        {featured ? <FeaturedLot lot={featured} onCountdownEnd={refetchAll} /> : live.isPending ? <FeaturedLotSkeleton /> : <WelcomeHero />}

        <LotSection
          area="live"
          title={t('home.sections.live')}
          lots={live.data?.items}
          total={live.data?.counts.live}
          loading={live.isPending}
          emptyTitle={t('home.empty.liveTitle')}
          emptyText={t('home.empty.liveText')}
          onCountdownEnd={refetchAll}
        />
        <LotSection
          area="scheduled"
          title={t('home.sections.scheduled')}
          lots={scheduled.data?.items}
          total={scheduled.data?.counts.scheduled}
          loading={scheduled.isPending}
          emptyTitle={t('home.empty.scheduledTitle')}
          emptyText={t('home.empty.scheduledText')}
        />
        <LotSection
          area="ended"
          title={t('home.sections.ended')}
          lots={ended.data?.items}
          total={ended.data?.counts.ended}
          loading={ended.isPending}
          emptyTitle={t('home.empty.endedTitle')}
          emptyText={t('home.empty.endedText')}
        />
        <HowItWorks />
      </div>
    </PageShell>
  );
}
