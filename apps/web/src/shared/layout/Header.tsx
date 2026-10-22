import { useState, type FormEvent } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PERMISSIONS } from '@leiloes/shared';
import { useAuth } from '@/domains/auth';
import { ButtonLink } from '../ui';
import { BalanceChip } from './BalanceChip';
import { LanguageSwitcher } from './LanguageSwitcher';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

interface NavEntry {
  to: string;
  label: string;
  testId: string;
  end?: boolean;
}

/** Role-aware header: what is shown depends on the session and on PERMISSIONS (never on role names, BR-RBAC-06). */
export function Header() {
  const { t } = useTranslation();
  const { user, loading, can } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const nav: NavEntry[] = [
    { to: '/', label: t('nav.home'), testId: 'layout-nav-home', end: true },
    { to: '/auctions', label: t('nav.auctions'), testId: 'layout-nav-auctions' },
  ];
  if (can(PERMISSIONS.BIDS_VIEW_OWN)) nav.push({ to: '/my-bids', label: t('nav.myBids'), testId: 'layout-nav-my-bids' });
  if (can(PERMISSIONS.WALLET_VIEW)) nav.push({ to: '/wallet', label: t('nav.wallet'), testId: 'layout-nav-wallet' });
  if (can(PERMISSIONS.LOT_VIEW_OWN)) nav.push({ to: '/seller', label: t('nav.sellerPanel'), testId: 'layout-nav-seller', end: true });
  if (can(PERMISSIONS.LOT_CREATE)) nav.push({ to: '/seller/lots/new', label: t('nav.newLot'), testId: 'layout-nav-new-lot' });

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/auctions?q=${encodeURIComponent(q)}` : '/auctions');
  }

  return (
    <>
      <header className="topbar" data-testid="layout-header">
        <div className="wrap bar">
          <Link className="logo" to="/" data-testid="layout-logo">
            <b>{t('app.logoMark')}</b> {t('app.shortName')}
          </Link>
          <form className="search" role="search" onSubmit={onSearch}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('nav.searchPlaceholder')}
              aria-label={t('nav.searchPlaceholder')}
              data-testid="layout-search"
            />
          </form>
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
      <nav className="subnav" aria-label={t('a11y.mainNavigation')} data-testid="layout-nav">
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
