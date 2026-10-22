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
  layout: {
    header: 'layout-header',
    brand: 'layout-logo',
    nav: 'layout-nav',
    navPrefix: 'layout-nav-', // + home | auctions | my-bids | wallet | seller | new-lot
    search: 'layout-search',
    signIn: 'layout-sign-in',
    signUp: 'layout-sign-up',
    userMenu: 'layout-user-menu',
    signOut: 'layout-sign-out',
    sellerPanelLink: 'layout-seller-panel',
    balance: 'layout-balance',
    balanceValue: 'layout-balance-value',
    notifications: 'layout-notifications',
    themeToggle: 'layout-theme-toggle',
    footer: 'layout-footer',
    languageSwitcher: 'language-switcher', // NOT prefixed with "layout-"
    languageButtonPrefix: 'language-switcher-', // + 'en' | 'pt-BR'
  },
  page: {
    home: 'page-home',
    showcase: 'page-showcase',
    room: 'page-room',
    signIn: 'page-sign-in',
    signUp: 'page-sign-up',
    wallet: 'page-wallet',
    myBids: 'page-my-bids',
    sellerPanel: 'page-seller-panel',
    newLot: 'page-new-lot',
    receipt: 'page-receipt',
    audit: 'page-audit',
    forbidden: 'page-forbidden',
    notFound: 'page-not-found',
    verificationFailed: 'page-verification-failed',
  },
  auth: {
    // sign-in and sign-up share the field ids (auth-email, auth-password, auth-submit); they live on different pages
    loginForm: 'auth-sign-in-form',
    registerForm: 'auth-sign-up-form',
    loginEmail: 'auth-email',
    loginPassword: 'auth-password',
    loginSubmit: 'auth-submit',
    registerName: 'auth-display-name',
    registerEmail: 'auth-email',
    registerPassword: 'auth-password',
    registerRoleGroup: 'auth-role',
    registerRolePrefix: 'auth-role-', // + 'bidder' | 'auctioneer'
    registerSubmit: 'auth-submit',
    switchLink: 'auth-switch-link',
    formError: 'auth-error', // form-level banner (e.g. INVALID_CREDENTIALS)
    forbidden: 'auth-forbidden',
    userMenu: 'layout-user-menu',
  },
  showcase: {
    tabs: 'auctions-showcase-tabs',
    tabPrefix: 'auctions-showcase-tab-', // + live | scheduled | ended
    filters: 'auctions-showcase-filters',
    search: 'auctions-showcase-search',
    min: 'auctions-showcase-min',
    max: 'auctions-showcase-max',
    within: 'auctions-showcase-within',
    clear: 'auctions-showcase-clear',
    order: 'auctions-showcase-order',
    total: 'auctions-showcase-total', // data-total
    results: 'auctions-showcase-results',
    empty: 'auctions-showcase-empty',
    error: 'auctions-showcase-error',
    retry: 'auctions-showcase-retry',
    pagination: 'auctions-showcase-pagination', // + -prev | -next | -page-N
  },
  lotCard: {
    card: 'auctions-lot-card', // data-lot-id, data-state, data-variant
    link: 'auctions-lot-card-link',
    title: 'auctions-lot-card-title',
    bid: 'auctions-lot-card-bid', // data-cents
    badge: 'auctions-lot-card-badge',
    countdown: 'auctions-lot-card-countdown', // data-remaining-ms
    result: 'auctions-lot-card-result',
  },
  home: {
    hero: 'auctions-home-hero',
    welcome: 'auctions-home-welcome',
    sectionPrefix: 'auctions-home-section-', // + live | scheduled | ended
    gridPrefix: 'auctions-home-grid-',
    emptyPrefix: 'auctions-home-empty-',
    seeAllPrefix: 'auctions-home-see-all-',
  },
  room: {
    page: 'page-room',
    state: 'auctions-room-state', // data-state
    title: 'auctions-room-title',
    cancelled: 'auctions-room-cancelled',
    notFound: 'auctions-room-not-found',
  },
  security: {
    retry: 'security-retry',
    back: 'security-back',
    stillFailing: 'security-still-failing',
    reasonCode: 'security-reason-code',
  },
  auctions: { bidInput: tid('auctions', 'bid-input'), bidSubmit: tid('auctions', 'bid-submit') },
  audit: { status: tid('audit', 'status') },
} as const;

/** Third-party Turnstile iframe (must stay invisible, BR-SEC-02). */
export const TURNSTILE_VISIBLE_IFRAME = 'iframe[src*="challenges.cloudflare.com"]:visible';

/** Web routes used by E2E helpers (keep in sync with apps/web/src/app/router.tsx). */
export const ROUTES = {
  home: '/',
  register: '/sign-up',
  login: '/sign-in',
  showcase: '/auctions',
  wallet: '/wallet',
  myBids: '/my-bids',
  seller: '/seller',
  newLot: '/seller/lots/new',
  verificationFailed: '/verification-failed',
  receipt: (code: string) => `/receipts/${code}`,
  lot: (id: string) => `/lots/${id}`,
  audit: (id: string) => `/lots/${id}/audit`,
} as const;
