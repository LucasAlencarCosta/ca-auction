import { useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/domains/auth';
import { useDialogBehavior } from '../lib/useDialogBehavior';
import { ButtonLink, Button } from '../ui';
import { HeaderSearch } from './HeaderSearch';
import { LanguageSwitcher } from './LanguageSwitcher';
import { type NavEntry } from './navigation';
import { ThemeToggle } from './ThemeToggle';

interface NavDrawerProps {
  id: string;
  nav: NavEntry[];
  onClose: () => void;
}

/** Mobile/tablet navigation: a modal side panel with search, permission-based links, account actions, language and theme. */
export function NavDrawer({ id, nav, onClose }: NavDrawerProps) {
  const { t } = useTranslation();
  const { user, loading, signOut } = useAuth();
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useDialogBehavior(panel, { active: true, onEscape: onClose, initialFocus: closeButton });

  return (
    <div
      className="nav-drawer-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="layout-drawer-backdrop"
    >
      <div id={id} ref={panel} className="nav-drawer" role="dialog" aria-modal="true" aria-label={t('nav.menu')} data-testid="layout-drawer">
        <div className="drawer-head">
          <span className="drawer-title">{t('nav.menu')}</span>
          <button ref={closeButton} type="button" className="icon-btn" aria-label={t('nav.closeMenu')} onClick={onClose} data-testid="layout-drawer-close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <HeaderSearch onDone={onClose} />

        <nav aria-label={t('a11y.mainNavigation')} data-testid="layout-nav">
          {nav.map((entry) => (
            <NavLink key={entry.to} to={entry.to} end={entry.end} className={({ isActive }) => (isActive ? 'active' : '')} onClick={onClose} data-testid={entry.testId}>
              {entry.label}
            </NavLink>
          ))}
        </nav>

        {!loading && user && (
          <div className="drawer-actions">
            <div className="who">
              <b>{user.displayName}</b>
              <div className="muted">{t(`auth:roles.${user.role}.subtitle`, { defaultValue: user.role })}</div>
            </div>
            <Button
              variant="ghost"
              block
              onClick={() => {
                onClose();
                void signOut();
              }}
              data-testid="layout-sign-out"
            >
              {t('nav.signOut')}
            </Button>
          </div>
        )}
        {!loading && !user && (
          <div className="drawer-actions">
            <ButtonLink to="/sign-up" variant="gold" block data-testid="layout-sign-up">
              {t('nav.signUp')}
            </ButtonLink>
            <ButtonLink to="/sign-in" variant="ghost" block data-testid="layout-sign-in">
              {t('nav.signIn')}
            </ButtonLink>
          </div>
        )}

        <div className="drawer-prefs">
          <div className="group">
            <LanguageSwitcher />
          </div>
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}
