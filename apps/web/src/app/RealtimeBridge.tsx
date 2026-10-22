import { useTranslation } from 'react-i18next';
import { useWalletLiveUpdates } from '@/domains/payments';
import { notifications } from '@/shared/lib/notifications';
import { useUserSocket } from '@/shared/lib/socket';
import { useToast } from '@/shared/ui';

/**
 * App-wide listener for the signed-in user's private realtime events (renders nothing):
 *  - wallet:updated -> keeps the cached wallet fresh (header balance, wallet page)
 *  - lot:outbid     -> header bell + toast
 */
export function RealtimeBridge() {
  const { t } = useTranslation();
  const toast = useToast();
  useWalletLiveUpdates();
  useUserSocket({
    onOutbid: (e) => {
      notifications.push({
        key: 'notifications.outbid',
        values: { title: e.title, amount: e.currentBidCents },
        href: `/lots/${e.lotId}`,
      });
      toast.show({ tone: 'info', message: t('notifications.outbidToast', { title: e.title }) });
    },
  });
  return null;
}
