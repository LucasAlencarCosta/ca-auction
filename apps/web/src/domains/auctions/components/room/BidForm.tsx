import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS, type LotRoom } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { useWallet } from '@/domains/payments';
import { translateError } from '@/shared/i18n';
import { ApiClientError } from '@/shared/lib/api';
import { cx } from '@/shared/lib/cx';
import { useServerNow } from '@/shared/lib/serverClock';
import { Button, Money, MoneyInput, useToast } from '@/shared/ui';
import { usePlaceBid } from '../../api/bidsMutations';
import { bidBlockReason, signInToBidPath, type RoomConnection } from '../../api/roomState';
import './room.css';

export interface BidFormProps {
  room: LotRoom;
  connection: RoomConnection;
  /** Amount restored after login (`?amount=` in the URL, BR-BID-05). */
  initialAmountCents?: number | null;
}

interface Refusal {
  code: string;
  data?: Record<string, unknown>;
}

/**
 * The bid form. Bidders: prefilled with the minimum, one attempt at a time (fresh idempotency key each), refusals shown inline
 * translated by code with the typed value kept. Visitors keep it enabled and are sent to sign in with the amount (BR-BID-05).
 * Disabled with an explanation for the leader, not started / ended / cancelled lots, auctioneers and while reconnecting.
 */
export function BidForm({ room, connection, initialAmountCents = null }: BidFormProps) {
  const { t } = useTranslation('auctions');
  const navigate = useNavigate();
  const toast = useToast();
  const { user, can } = useAuth();
  const wallet = useWallet();
  const placeBid = usePlaceBid(room.id);
  const serverNowMs = useServerNow(1000);

  const [valueCents, setValueCents] = useState<number | null>(initialAmountCents ?? room.minNextBidCents);
  console.log('PROBE render', { valueCents });
  useEffect(() => { console.log('PROBE mount'); return () => console.log('PROBE unmount'); }, []);
  const [dirty, setDirty] = useState(initialAmountCents != null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const attempting = useRef(false); // guards double clicks before React re-renders the disabled button

  // untouched input follows the minimum as new bids arrive
  useEffect(() => {
    console.log('PROBE effect', { dirty, min: room.minNextBidCents });
    if (!dirty) setValueCents(room.minNextBidCents);
  }, [dirty, room.minNextBidCents]);

  const isVisitor = !user;
  const canBid = isVisitor || can(PERMISSIONS.BID_PLACE);
  const blocked = bidBlockReason({ room, serverNowMs, canBid, connection });
  const availableCents = isVisitor ? undefined : wallet.data?.availableCents;
  const refusedMin = typeof refusal?.data?.minNextBidCents === 'number' ? (refusal.data.minNextBidCents as number) : 0;
  const minCents = Math.max(room.minNextBidCents, refusedMin);

  function goSignIn(amountCents: number) {
    navigate(signInToBidPath(room.id, amountCents));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (blocked || attempting.current) return;
    setRefusal(null);
    if (valueCents == null || valueCents <= 0) {
      setRefusal({ code: 'BID_INVALID_AMOUNT' });
      return;
    }
    if (isVisitor) {
      goSignIn(valueCents);
      return;
    }
    attempting.current = true;
    try {
      await placeBid.mutateAsync({ amountCents: valueCents });
      setDirty(false);
      toast.success(t('room.bid.placed', { amount: valueCents }));
    } catch (err) {
      const apiErr = err instanceof ApiClientError ? err : undefined;
      if (apiErr?.code === 'AUTH_REQUIRED') goSignIn(valueCents); // session expired while the room was open
      else setRefusal({ code: apiErr?.code ?? 'INTERNAL_ERROR', data: apiErr?.data }); // the typed value stays
    } finally {
      attempting.current = false;
    }
  }

  return (
    <div className="bidform-wrap" data-testid="auctions-bid-form" data-blocked={blocked ?? undefined}>
      <form className="bidform" onSubmit={onSubmit} noValidate>
        <MoneyInput
          valueCents={valueCents}
          onChangeCents={(cents) => {
            setValueCents(cents);
            setDirty(true);
            setRefusal(null);
          }}
          invalid={!!refusal}
          disabled={!!blocked}
          className={cx(blocked && 'disabled')}
          aria-label={t('room.bid.amountLabel')}
          data-testid="auctions-bid-input"
        />
        <Button type="submit" size="lg" loading={placeBid.isPending} disabled={!!blocked} data-testid="auctions-bid-submit">
          {isVisitor ? t('room.bid.signInToBid') : t('room.bid.submit')}
        </Button>
      </form>

      {refusal && (
        <div className="hint err mt8 bid-error" role="alert" data-testid="auctions-bid-error" data-code={refusal.code}>
          {translateError(t, refusal)}
          {refusal.code === 'BID_INSUFFICIENT_BALANCE' && (
            <Link to="/wallet" data-testid="auctions-bid-deposit-link">
              {t('room.bid.addBalance')}
            </Link>
          )}
        </div>
      )}

      {blocked ? (
        <div className="hint mt8" data-testid="auctions-bid-blocked" data-reason={blocked}>
          {t(`room.bid.blocked.${blocked}`, { startsAt: room.startsAt })}
        </div>
      ) : (
        <div className="row between mt8 actions-line">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setValueCents(minCents);
              setDirty(false);
              setRefusal(null);
            }}
            data-testid="auctions-bid-min"
          >
            {t('room.bid.minButton')} · <Money cents={minCents} />
          </Button>
          <span className="hint" data-testid="auctions-bid-balance">
            {availableCents !== undefined ? (
              <>
                {t('room.bid.available')} <b><Money cents={availableCents} data-testid="auctions-bid-available" /></b>
              </>
            ) : (
              t('room.bid.minAccepted')
            )}
          </span>
        </div>
      )}
    </div>
  );
}
