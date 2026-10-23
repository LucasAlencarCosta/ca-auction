import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { useMediaQuery } from '../lib/useMediaQuery';
import { ButtonLink } from '../ui';
import { BalanceChip } from './BalanceChip';
import { HeaderSearch } from './HeaderSearch';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NavDrawer } from './NavDrawer';
import { useNavEntries } from './navigation';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

/** Below this width the header switches to the compact layout (hamburger + drawer). Keep in sync with app.css. */
export const HEADER_COMPACT_QUERY = '(max-width: 860px)';

/**
 * Role-aware header. Desktop: logo, search, language, theme, account area + a sub-navigation bar.
 * Compact (<= 860px): logo, balance chip, bell and a hamburger that opens a drawer with everything else.
 */
export function Header() {
  const { t } = useTranslation();
  const { user, loading, can } = useAuth();
  const nav = useNavEntries();
  const compact = useMediaQuery(HEADER_COMPACT_QUERY);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const location = useLocation();
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  useEffect(() => closeDrawer(), [location.pathname, closeDrawer]);
  const open = compact && drawerOpen;

  const logo = (
    <Link className="logo" to="/" data-testid="layout-logo">
      <b>{t('app.logoMark')}</b> {t('app.shortName')}
    </Link>
  );

  if (compact) {
    return (
      <header className="topbar" data-testid="layout-header">
        <div className="wrap bar">
          {logo}
          <div className="actions">
            {!loading && user && can(PERMISSIONS.WALLET_VIEW) && <BalanceChip />}
            {!loading && user && <NotificationBell />}
            <button
              ref={menuButton}
              type="button"
              className="icon-btn menu-toggle"
              aria-label={t('nav.menu')}
              aria-expanded={open}
              aria-haspopup="dialog"
              aria-controls={open ? drawerId : undefined}
              onClick={() => setDrawerOpen(true)}
              data-testid="layout-menu-toggle"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
          </div>
        </div>
        {open && <NavDrawer id={drawerId} nav={nav} onClose={closeDrawer} />}
      </header>
    );
  }

  return (
    <>
      <header className="topbar" data-testid="layout-header">
        <div className="wrap bar">
          {logo}
          <HeaderSearch />
          <div className="actions">
            <LanguageSwitcher />
            <ThemeToggle />
            {!loading && !user && (
              <>
                <ButtonLink to="/sign-in" variant="ghost" size="sm" data-testid="layout-sign-in">
                  {t('nav.signIn')}
                </ButtonLink>
                <ButtonLink to="/sign-up" variant="gold" size="sm" data-testid="layout-sign-up">
                  {t('nav.signUp')}
                </ButtonLink>
              </>
            )}
            {!loading && user && (
              <>
                {can(PERMISSIONS.LOT_VIEW_OWN) && (
                  <ButtonLink to="/seller" variant="ghost" size="sm" data-testid="layout-seller-panel">
                    {t('nav.sellerPanel')}
                  </ButtonLink>
                )}
                {can(PERMISSIONS.WALLET_VIEW) && <BalanceChip />}
                <NotificationBell />
                <UserMenu user={user} />
              </>
            )}
          </div>
        </div>
      </header>
      <nav className="subnav desktop-only" aria-label={t('a11y.mainNavigation')} data-testid="layout-nav">
        <div className="wrap">
          {nav.map((entry) => (
            <NavLink key={entry.to} to={entry.to} end={entry.end} className={({ isActive }) => (isActive ? 'active' : '')} data-testid={entry.testId}>
              {entry.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
}
