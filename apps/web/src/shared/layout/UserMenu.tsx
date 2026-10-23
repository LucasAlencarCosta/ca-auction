import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS, type PublicUser } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { useDismissable } from './useDismissable';

/** Account menu (WAI-ARIA menu button): Enter/Space/ArrowDown opens and focuses the first item, arrows/Home/End move, Escape closes. */
export function UserMenu({ user }: { user: PublicUser }) {
  const { t } = useTranslation();
  const { can, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const focusFirst = useRef(false);
  const close = useCallback(() => setOpen(false), []);
  const location = useLocation();

  useDismissable(ref, trigger, open, close);
  useEffect(() => close(), [location.pathname, close]);
  useEffect(() => {
    if (open && focusFirst.current) ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    focusFirst.current = false;
  }, [open]);

  function onTriggerKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusFirst.current = true;
      setOpen(true);
    }
  }

  function onPanelKey(e: KeyboardEvent<HTMLDivElement>) {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (e.key === 'ArrowDown') next = (index + 1) % items.length;
    else if (e.key === 'ArrowUp') next = (index - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    items[next]?.focus();
  }

  return (
    <div className="user-menu" ref={ref}>
      <button
        ref={trigger}
        type="button"
        className="btn btn-ghost btn-sm"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`${t('a11y.userMenu')}: ${user.displayName}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onTriggerKey}
        data-testid="layout-user-menu"
      >
        {user.displayName} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div id={panelId} className="user-menu-panel" role="menu" aria-label={t('a11y.userMenu')} onKeyDown={onPanelKey}>
          <div className="who" role="presentation">
            <b>{user.displayName}</b>
            <div className="muted">{t(`auth:roles.${user.role}.subtitle`, { defaultValue: user.role })}</div>
          </div>
          {can(PERMISSIONS.WALLET_VIEW) && (
            <Link to="/wallet" role="menuitem" onClick={close}>
              {t('nav.wallet')}
            </Link>
          )}
          {can(PERMISSIONS.BIDS_VIEW_OWN) && (
            <Link to="/my-bids" role="menuitem" onClick={close}>
              {t('nav.myBids')}
            </Link>
          )}
          {can(PERMISSIONS.LOT_VIEW_OWN) && (
            <Link to="/seller" role="menuitem" onClick={close}>
              {t('nav.sellerPanel')}
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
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
