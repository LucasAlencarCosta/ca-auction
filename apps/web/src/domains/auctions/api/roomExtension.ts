import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LotRoom } from '@leiloes/shared';
import { useToast } from '@/shared/ui';

export interface ExtensionNotice {
  id: number;
  addedMs: number;
}

const BADGE_MS = 12_000;

/**
 * BR-TIME-03: tells the user that the lot was extended. It watches the room's `extendedMs`, so it reacts the same way
 * to a `lot:extended` event, a poll response (visitors) or the response of the user's own bid.
 * Returns the notice to show as the "+2 min" badge on the timer (it clears itself) and fires a toast.
 */
export function useExtensionNotice(room: Pick<LotRoom, 'id' | 'extendedMs' | 'endsAt'> | undefined): ExtensionNotice | null {
  const { t } = useTranslation('auctions');
  const toast = useToast();
  const [notice, setNotice] = useState<ExtensionNotice | null>(null);
  const seen = useRef<{ lotId: string; extendedMs: number } | null>(null);
  const counter = useRef(0);

  const lotId = room?.id;
  const extendedMs = room?.extendedMs;
  const endsAt = room?.endsAt;
  useEffect(() => {
    if (lotId === undefined || extendedMs === undefined) return;
    const prev = seen.current;
    seen.current = { lotId, extendedMs };
    if (!prev || prev.lotId !== lotId || extendedMs <= prev.extendedMs) return; // first load or no new extension
    const addedMs = extendedMs - prev.extendedMs;
    counter.current += 1;
    setNotice({ id: counter.current, addedMs });
    toast.show({
      tone: 'info',
      title: t('room.extension.toastTitle'),
      message: t('room.extension.toastMessage', { minutes: Math.round(addedMs / 60_000), endsAt }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lotId, extendedMs]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), BADGE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  return notice;
}
