import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';

export function Footer() {
  const { t } = useTranslation();
  const { user, can } = useAuth();
  return (
    <footer className="footer" data-testid="layout-footer">
      <div className="wrap">
        <div className="cols" style={{ gridTemplateColumns: '1.4fr 1fr 1fr' }}>
          <div>
            <div className="logo" style={{ color: 'var(--cream)', fontSize: 22 }}>
              <b>{t('app.logoMark')}</b> {t('app.shortName')}
            </div>
            <p style={{ maxWidth: 260, marginTop: 12 }}>{t('footer.description')}</p>
          </div>
          <div>
            <div className="foot-title" role="heading" aria-level={2}>{t('footer.auctionsTitle')}</div>
            <Link to="/auctions?area=live">{t('footer.live')}</Link>
            <Link to="/auctions?area=scheduled">{t('footer.scheduled')}</Link>
            <Link to="/auctions?area=ended">{t('footer.ended')}</Link>
          </div>
          <div>
            <div className="foot-title" role="heading" aria-level={2}>{t('footer.accountTitle')}</div>
            {!user && <Link to="/sign-up">{t('nav.signUp')}</Link>}
            {!user && <Link to="/sign-in">{t('nav.signIn')}</Link>}
            {can(PERMISSIONS.WALLET_VIEW) && <Link to="/wallet">{t('nav.wallet')}</Link>}
            {can(PERMISSIONS.LOT_VIEW_OWN) && <Link to="/seller">{t('nav.sellerPanel')}</Link>}
          </div>
        </div>
        <div className="copy">
          <span>{t('footer.copyright', { year: new Date().getFullYear() })}</span>
          <span>{t('footer.credits')}</span>
        </div>
      </div>
    </footer>
  );
}
