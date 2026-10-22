import type { Locator, Page } from '@playwright/test';

/**
 * Test-id convention (CLAUDE.md section 4): `data-testid="<domain>-<element>"`, kebab-case.
 * Domains: auth | payments | catalog | auctions | audit | security | layout | ui.
 * Examples: `auctions-bid-input`, `auctions-bid-submit`, `payments-balance-available`, `audit-status`.
 * Prefer these over text or roles (text is translated). Use role/text only when i18n-stable.
 */
export type Domain = 'auth' | 'payments' | 'catalog' | 'auctions' | 'audit' | 'security' | 'layout' | 'ui';

/** Builds a test id: tid('auctions', 'bid-input') -> 'auctions-bid-input'. */
export const tid = (domain: Domain, element: string) => `${domain}-${element}`;

/** Locator by `<domain>-<element>`. */
export const byTid = (scope: Page | Locator, domain: Domain, element: string): Locator => scope.getByTestId(tid(domain, element));

/**
 * Registry of the ids E2E specs share. Add an entry when the web exposes a new id, so renames happen in one place.
 * (Only ids the web agreed to expose; verify against apps/web before relying on a new one.)
 */
export const TID = {
  layout: { brand: tid('layout', 'brand'), languageSwitcher: tid('layout', 'language-switcher') },
  auth: {
    loginForm: tid('auth', 'login-form'),
    registerForm: tid('auth', 'register-form'),
    registerName: tid('auth', 'register-name'),
    registerEmail: tid('auth', 'register-email'),
    registerPassword: tid('auth', 'register-password'),
    registerRolePrefix: 'auth-register-role-', // + 'bidder' | 'auctioneer'
    registerSubmit: tid('auth', 'register-submit'),
    userMenu: tid('auth', 'user-menu'),
  },
  auctions: { bidInput: tid('auctions', 'bid-input'), bidSubmit: tid('auctions', 'bid-submit') },
  audit: { status: tid('audit', 'status') },
} as const;

/** Third-party Turnstile iframe (must stay invisible, BR-SEC-02). */
export const TURNSTILE_VISIBLE_IFRAME = 'iframe[src*="challenges.cloudflare.com"]:visible';

/** Web routes used by E2E helpers (keep in sync with apps/web/src/app/router.tsx). */
export const ROUTES = {
  home: '/',
  register: '/register',
  login: '/login',
  lot: (id: string) => `/lots/${id}`,
  audit: (id: string) => `/lots/${id}/audit`,
} as const;
