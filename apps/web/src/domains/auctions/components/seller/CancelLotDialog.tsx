import { useTranslation } from 'react-i18next';
import type { SellerLotRow } from '@leiloes/shared';
import { Banner, ConfirmDialog } from '@/shared/ui';

export interface CancelLotDialogProps {
  lot: Pick<SellerLotRow, 'id' | 'title'> | null;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmation before cancelling a lot without bids (BR-LOT-07); the API still refuses if a bid arrived meanwhile (BR-LOT-11). */
export function CancelLotDialog({ lot, loading, onConfirm, onClose }: CancelLotDialogProps) {
  const { t } = useTranslation('auctions');
  return (
    <ConfirmDialog
      open={lot !== null}
      title={t('seller.cancelDialog.title', { title: lot?.title ?? '' })}
      message={
        <>
          <p className="muted">{t('seller.cancelDialog.text')}</p>
          <Banner tone="info" className="mt16">
            {t('seller.cancelDialog.irreversible')}
          </Banner>
        </>
      }
      confirmLabel={t('seller.cancelDialog.confirm')}
      cancelLabel={t('seller.cancelDialog.keep')}
      confirmVariant="danger"
      loading={loading}
      onConfirm={onConfirm}
      onCancel={onClose}
      data-testid="auctions-seller-cancel-dialog"
    />
  );
}
