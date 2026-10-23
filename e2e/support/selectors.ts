import type { Locator, Page } from '@playwright/test';

/**
 * Test-id convention (CLAUDE.md section 4): `data-testid="<domain>-<element>"`, kebab-case.
 * Domains passed to tid()/byTid(): auth | payments | catalog | auctions | audit | security | layout (the shared header/footer).
 * Some real ids do not follow `<domain>-<element>` and are registered as plain constants in TID, never built with tid():
 * `page-*` (one per route), `toast`, `language-switcher*`, `stage-fallback`, `pagination`, `countdown-announcer`, `error-boundary*`.
 * There are no `ui-*` ids.
 * Examples: `auctions-bid-input`, `auctions-bid-submit`, `payments-balance-available`, `audit-status`.
 * Prefer these over text or roles (text is translated). Use role/text only when i18n-stable.
 */
export type Domain = 'auth' | 'payments' | 'catalog' | 'auctions' | 'audit' | 'security' | 'layout';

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
    timer: 'auctions-room-timer', // data-remaining-ms, data-state
    extensionBadge: 'auctions-room-extension-badge',
    extendedTotal: 'auctions-room-extended-total',
    capNote: 'auctions-room-cap-note',
    stale: 'auctions-room-stale',
    error: 'auctions-room-error',
    viewerStatus: 'auctions-viewer-status', // data-status (NONE|LEADING|OUTBID|WON|LOST|VISITOR|AUCTIONEER), data-rank
    connection: 'auctions-connection', // data-state (connecting|connected|reconnecting|polling)
    reconnectingBanner: 'auctions-reconnecting-banner',
    bidForm: 'auctions-bid-form', // data-blocked (reason)
    bidError: 'auctions-bid-error', // data-code
    bidBlocked: 'auctions-bid-blocked', // data-reason
    bidMin: 'auctions-bid-min',
    bidAvailable: 'auctions-bid-available', // data-cents
    bidDepositLink: 'auctions-bid-deposit-link',
    priceCurrent: 'auctions-price-current', // wrapper; the amount is the inner [data-cents]
    priceMin: 'auctions-price-min',
    priceCount: 'auctions-price-count',
    historySection: 'auctions-bid-history-section',
    historyRow: 'auctions-bid-history-row',
    resultPanel: 'auctions-result-panel', // data-outcome, data-won
    resultAmount: 'auctions-result-amount', // data-cents
    resultReceiptLink: 'auctions-result-receipt-link',
    toast: 'toast', // data-tone
  },
  myBids: {
    tabs: 'auctions-my-bids-tabs',
    tabPrefix: 'auctions-my-bids-tab-', // + participating | history
    panel: 'auctions-my-bids-panel', // data-tab
    list: 'auctions-my-bids-list',
    empty: 'auctions-my-bids-empty', // data-tab
    row: 'auctions-my-bid-row', // data-lot-id, data-status
    status: 'auctions-my-bid-status', // data-status, data-rank
    title: 'auctions-my-bid-title',
    receipt: 'auctions-my-bid-receipt',
    auditLink: 'auctions-my-bid-audit-link',
    roomLink: 'auctions-my-bid-room-link',
    pagination: 'auctions-my-bids-pagination',
  },
  catalog: {
    page: 'page-item-search',
    searchInput: 'catalog-search-input',
    searchSubmit: 'catalog-search-submit',
    idle: 'catalog-search-idle',
    loading: 'catalog-search-loading',
    empty: 'catalog-search-empty',
    unavailable: 'catalog-search-unavailable',
    rateLimited: 'catalog-search-rate-limited',
    error: 'catalog-search-error',
    retry: 'catalog-search-retry',
    recent: 'catalog-search-recent',
    recentEmpty: 'catalog-search-recent-empty',
    results: 'catalog-results',
    summary: 'catalog-results-summary',
    itemCard: 'catalog-item-card', // data-source-id
    itemTitle: 'catalog-item-title',
    itemChoose: 'catalog-item-choose',
    itemInAuction: 'catalog-item-in-auction',
    itemFromPrevious: 'catalog-item-from-previous',
    itemSourceLink: 'catalog-item-source-link',
    attributePrefix: 'catalog-item-attribute-', // + set | rarity | releaseDate | type | artist
    imageFallback: 'stage-fallback',
  },
  newLot: {
    steps: 'auctions-new-lot-steps',
    stepPrefix: 'auctions-new-lot-step-', // + search | conditions | review (data-state)
    item: 'auctions-new-lot-item',
    form: 'auctions-new-lot-form',
    startingBid: 'auctions-new-lot-starting-bid', // the <input>
    startingBidError: 'auctions-new-lot-starting-bid-field-error',
    minIncrement: 'auctions-new-lot-min-increment',
    minIncrementError: 'auctions-new-lot-min-increment-field-error',
    startNow: 'auctions-new-lot-start-now',
    startScheduled: 'auctions-new-lot-start-scheduled',
    startDate: 'auctions-new-lot-start-date',
    startTime: 'auctions-new-lot-start-time',
    startsAtError: 'auctions-new-lot-starts-at-error',
    endDate: 'auctions-new-lot-end-date',
    endTime: 'auctions-new-lot-end-time',
    endsAtError: 'auctions-new-lot-ends-at-error',
    duration: 'auctions-new-lot-duration',
    timezoneNote: 'auctions-new-lot-timezone-note',
    description: 'auctions-new-lot-description',
    banner: 'auctions-new-lot-error',
    back: 'auctions-new-lot-back',
    submit: 'auctions-new-lot-submit',
    missing: 'auctions-new-lot-missing',
  },
  review: {
    page: 'page-review-lot',
    summary: 'auctions-review-summary',
    item: 'auctions-review-item',
    startingBid: 'auctions-review-starting-bid',
    minIncrement: 'auctions-review-min-increment',
    startsAt: 'auctions-review-starts-at',
    endsAt: 'auctions-review-ends-at',
    duration: 'auctions-review-duration',
    description: 'auctions-review-description',
    warning: 'auctions-review-warning',
    error: 'auctions-review-error', // data-code
    publish: 'auctions-review-publish',
    chooseAnother: 'auctions-review-choose-another',
    back: 'auctions-review-back',
  },
  seller: {
    newLot: 'auctions-seller-new-lot',
    stats: 'auctions-seller-stats',
    statReceived: 'auctions-seller-stat-received',
    statLive: 'auctions-seller-stat-live',
    statScheduled: 'auctions-seller-stat-scheduled',
    statEnded: 'auctions-seller-stat-ended',
    tabs: 'auctions-seller-tabs',
    tabPrefix: 'auctions-seller-tab-', // + all | live | scheduled | ended | cancelled
    table: 'auctions-seller-table',
    row: 'auctions-seller-row',
    lotLink: 'auctions-seller-lot-link',
    state: 'auctions-seller-state',
    bidCount: 'auctions-seller-bid-count',
    result: 'auctions-seller-result',
    audit: 'auctions-seller-audit',
    cancel: 'auctions-seller-cancel',
    cancelReason: 'auctions-seller-cancel-reason',
    cancelDialog: 'auctions-seller-cancel-dialog',
    cancelConfirm: 'auctions-seller-cancel-dialog-confirm',
    cancelKeep: 'auctions-seller-cancel-dialog-cancel',
    cancelError: 'auctions-seller-cancel-error',
    cancelErrorDismiss: 'auctions-seller-cancel-error-dismiss',
    empty: 'auctions-seller-empty',
    emptyCreate: 'auctions-seller-empty-create',
    emptyTab: 'auctions-seller-table-empty',
    error: 'auctions-seller-error',
    retry: 'auctions-seller-retry',
    pagination: 'auctions-seller-pagination',
  },
  toast: 'toast',
  security: {
    retry: 'security-retry',
    back: 'security-back',
    stillFailing: 'security-still-failing',
    reasonCode: 'security-reason-code',
  },
  auctions: { bidInput: tid('auctions', 'bid-input'), bidSubmit: tid('auctions', 'bid-submit') },
  // verified against apps/web (UC04/UC05/UC15/UC17/UC18/UC19)
  payments: {
    page: 'page-wallet',
    total: 'payments-total-value', // data-cents
    committed: 'payments-committed-value', // data-cents
    available: 'payments-available-value', // data-cents
    depositForm: 'payments-deposit-form',
    depositInput: 'payments-deposit-input',
    depositSubmit: 'payments-deposit-submit',
    depositFieldError: 'payments-deposit-field-error', // field-level (client validation / DEPOSIT_INVALID_AMOUNT)
    depositError: 'payments-deposit-error', // form-level banner
    quickPrefix: 'payments-deposit-quick-', // + cents (10000 | 50000 | 100000)
    ledger: 'payments-ledger',
    ledgerRow: 'payments-ledger-row',
    ledgerType: 'payments-ledger-type', // data-type
    ledgerAmount: 'payments-ledger-amount', // data-cents, data-sign
    ledgerLot: 'payments-ledger-lot',
    ledgerEmpty: 'payments-ledger-empty-text',
    ledgerPagination: 'payments-ledger-pagination', // + -prev | -next | -page-N
  },
  receipt: {
    page: 'page-receipt',
    card: 'auctions-receipt',
    title: 'auctions-receipt-title',
    code: 'auctions-receipt-code',
    amount: 'auctions-receipt-amount', // data-cents
    issuedAt: 'auctions-receipt-issued-at',
    seller: 'auctions-receipt-seller',
    winner: 'auctions-receipt-winner',
    bidCount: 'auctions-receipt-bid-count',
    fingerprint: 'auctions-receipt-fingerprint', // data-full
    copy: 'auctions-receipt-copy',
    auditLink: 'auctions-receipt-audit',
    privacy: 'auctions-receipt-privacy',
    notFound: 'auctions-receipt-not-found',
    error: 'auctions-receipt-error',
    resultCopyLink: 'auctions-result-copy-link',
    myBidReceipt: 'auctions-my-bid-receipt',
    myBidCopyLink: 'auctions-my-bid-copy-link',
  },
  audit: {
    status: 'audit-seal', // data-status (INTACT|TAMPERED), data-first-broken-seq
    seal: 'audit-seal',
    sealText: 'audit-seal-text',
    heading: 'audit-heading',
    entryTable: 'audit-entry-table',
    entryRow: 'audit-entry-row',
    entrySeq: 'audit-entry-seq',
    entryChip: 'audit-entry-chip', // data-verified
    eventLabel: 'audit-event-label', // data-type, data-pseudonym
    entryAmount: 'audit-entry-amount', // data-cents
    firstBroken: 'audit-first-broken',
    result: 'audit-result', // data-state, data-outcome
    liveNote: 'audit-live-note',
    notFound: 'audit-not-found',
    error: 'audit-error',
    verifiedAt: 'audit-verified-at',
  },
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
  sellerItems: '/seller/items',
  reviewLot: '/seller/lots/new/review',
  verificationFailed: '/verification-failed',
  receipt: (code: string) => `/receipts/${code}`,
  lot: (id: string) => `/lots/${id}`,
  audit: (id: string) => `/lots/${id}/audit`,
} as const;
