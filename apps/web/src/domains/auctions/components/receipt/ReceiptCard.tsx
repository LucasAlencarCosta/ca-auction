import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ReceiptView } from '@leiloes/shared';
import { Button, ButtonLink, KeyValueList, Money, Stage } from '@/shared/ui';
import { useLocale } from '@/shared/i18n/useLocale';
import { formatDateTime } from '@/shared/lib/format';
import { PseudonymLabel } from '../LotCard';
import './receipt.css';

/** "9f2c1ab7e04d… 5c88a0e19b3f": the head and tail of the chain head are enough to compare at a glance. */
export function shortFingerprint(chainHead: string, edge = 12): string {
  return chainHead.length <= edge * 2 + 1 ? chainHead : `${chainHead.slice(0, edge)}… ${chainHead.slice(-edge)}`;
}

export interface ReceiptCardProps {
  receipt: ReceiptView;
  onCopyLink: () => void;
}

/** Public receipt (BR-SETTLE-06): never shows the winner's name, email or ids, only the pseudonym (BR-PRIV-01/02). */
export function ReceiptCard({ receipt, onCopyLink }: ReceiptCardProps) {
  const { t } = useTranslation('auctions');
  const locale = useLocale();
  return (
    <article className="receipt" data-testid="auctions-receipt" aria-labelledby="receipt-title">
      <div className="head">
        <div>
          <div className="label receipt-label">{t('receipt.label')}</div>
          <h1 className="serif receipt-title" id="receipt-title" data-testid="auctions-receipt-title">
            {receipt.title}
          </h1>
          {receipt.subtitle && (
            <div className="receipt-subtitle" data-testid="auctions-receipt-subtitle">
              {receipt.subtitle}
            </div>
          )}
        </div>
        <div className="right">
          <div className="hint receipt-code-label">{t('receipt.code')}</div>
          <b className="receipt-code" data-testid="auctions-receipt-code">
            {receipt.code}
          </b>
        </div>
      </div>

      <div className="body">
        <Stage src={receipt.imageUrl} alt={receipt.title} data-testid="auctions-receipt-image" />
        <div>
          <KeyValueList
            data-testid="auctions-receipt-details"
            items={[
              {
                label: t('receipt.finalAmount'),
                value: <Money className="receipt-amount" cents={receipt.finalCents} data-testid="auctions-receipt-amount" />,
              },
              {
                label: t('receipt.issuedAt'),
                value: (
                  <time dateTime={receipt.issuedAt} data-testid="auctions-receipt-issued-at">
                    {formatDateTime(receipt.issuedAt, locale)}
                  </time>
                ),
              },
              { label: t('receipt.seller'), value: <span data-testid="auctions-receipt-seller">{receipt.sellerName}</span> },
              { label: t('receipt.winner'), value: <PseudonymLabel code={receipt.winnerPseudonym} data-testid="auctions-receipt-winner" /> },
              { label: t('receipt.bidCount'), value: <span data-testid="auctions-receipt-bid-count">{receipt.bidCount}</span> },
              { label: t('receipt.source'), value: <span data-testid="auctions-receipt-source">{t(`receipt.sources.${receipt.source}`, { defaultValue: receipt.source })}</span> },
            ]}
          />

          <div className="mt24">
            <div className="hint">{t('receipt.fingerprint')}</div>
            <div className="hash" title={receipt.chainHead} data-testid="auctions-receipt-fingerprint" data-full={receipt.chainHead}>
              {shortFingerprint(receipt.chainHead)}
            </div>
          </div>

          <div className="row mt24 receipt-actions">
            <Button variant="dark" onClick={onCopyLink} data-testid="auctions-receipt-copy">
              {t('receipt.copyLink')}
            </Button>
            <ButtonLink variant="outline" to={`/lots/${receipt.lotId}/audit`} data-testid="auctions-receipt-audit">
              {t('receipt.viewAudit')}
            </ButtonLink>
          </div>
        </div>
      </div>

      <p className="receipt-privacy" data-testid="auctions-receipt-privacy">
        {t('receipt.privacy')} <Link to={`/lots/${receipt.lotId}`}>{t('receipt.viewLot')}</Link>
      </p>
    </article>
  );
}
