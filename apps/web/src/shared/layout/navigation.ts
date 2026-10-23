import { useTranslation } from 'react-i18next';
import { PERMISSIONS } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';

export interface NavEntry {
  to: string;
  label: string;
  testId: string;
  end?: boolean;
}

/** Navigation entries by PERMISSION (never by role name, BR-RBAC-06). */
export function useNavEntries(): NavEntry[] {
  const { t } = useTranslation();
  const { can } = useAuth();
  const nav: NavEntry[] = [
    { to: '/', label: t('nav.home'), testId: 'layout-nav-home', end: true },
    { to: '/auctions', label: t('nav.auctions'), testId: 'layout-nav-auctions' },
  ];
  if (can(PERMISSIONS.BIDS_VIEW_OWN)) nav.push({ to: '/my-bids', label: t('nav.myBids'), testId: 'layout-nav-my-bids' });
  if (can(PERMISSIONS.WALLET_VIEW)) nav.push({ to: '/wallet', label: t('nav.wallet'), testId: 'layout-nav-wallet' });
  if (can(PERMISSIONS.LOT_VIEW_OWN)) nav.push({ to: '/seller', label: t('nav.sellerPanel'), testId: 'layout-nav-seller', end: true });
  if (can(PERMISSIONS.LOT_CREATE)) nav.push({ to: '/seller/lots/new', label: t('nav.newLot'), testId: 'layout-nav-new-lot' });
  return nav;
}
