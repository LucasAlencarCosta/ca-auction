import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { notifications, useNotifications } from '../lib/notifications';
import { useDismissable } from './useDismissable';

export function NotificationBell() {
  const { t } = useTranslation();
  const items = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = items.some((i) => !i.read);

  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const location = useLocation();
  const close = useCallback(() => setOpen(false), []);
  useDismissable(ref, trigger, open, close);
  useEffect(() => close(), [location.pathname, close]);

  return (
    <div className="user-menu" ref={ref}>
      <button
        type="button"
        ref={trigger}
        className="icon-btn"
        aria-label={unread ? `${t('notifications.bell')} (${t('notifications.unread')})` : t('notifications.bell')}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          setOpen((v) => !v);
          if (!open) notifications.markAllRead();
        }}
        data-testid="layout-notifications"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
          <path d="M10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread && <span className="dot" aria-hidden="true" data-testid="layout-notifications-dot" />}
      </button>
      {open && (
        <div id={panelId} className="user-menu-panel" role="region" aria-label={t('notifications.title')} data-testid="layout-notifications-panel">
          {items.length === 0 && <div className="who muted">{t('notifications.empty')}</div>}
          {items.map((n) => {
            const text = t(n.key, n.values);
            return n.href ? (
              <Link key={n.id} to={n.href} onClick={() => setOpen(false)}>
                {text}
              </Link>
            ) : (
              <div key={n.id} className="who">
                {text}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
