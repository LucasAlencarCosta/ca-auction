import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS, type PublicUser } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';

export function UserMenu({ user }: { user: PublicUser }) {
  const { t } = useTranslation();
  const { can, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="user-menu" ref={ref}>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('a11y.userMenu')}
        onClick={() => setOpen((v) => !v)}
        data-testid="layout-user-menu"
      >
        {user.displayName} ▾
      </button>
      {open && (
        <div className="user-menu-panel" role="menu">
          <div className="who">
            <b>{user.displayName}</b>
            <div className="muted">{t(`auth:roles.${user.role}.subtitle`, { defaultValue: user.role })}</div>
          </div>
          {can(PERMISSIONS.WALLET_VIEW) && (
            <Link to="/wallet" role="menuitem" onClick={() => setOpen(false)}>
              {t('nav.wallet')}
            </Link>
          )}
          {can(PERMISSIONS.BIDS_VIEW_OWN) && (
            <Link to="/my-bids" role="menuitem" onClick={() => setOpen(false)}>
              {t('nav.myBids')}
            </Link>
          )}
          {can(PERMISSIONS.LOT_VIEW_OWN) && (
            <Link to="/seller" role="menuitem" onClick={() => setOpen(false)}>
              {t('nav.sellerPanel')}
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            data-testid="layout-sign-out"
          >
            {t('nav.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}
