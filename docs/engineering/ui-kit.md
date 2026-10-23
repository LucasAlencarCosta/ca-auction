# UI kit and component catalog

The reusable components of `apps/web`. Source: `apps/web/src/shared/ui` (the kit: 25 exported components plus `useToast`), `apps/web/src/shared/layout` (the application chrome) and `apps/web/src/domains/*/components` (domain components). Related: [web-architecture.md](web-architecture.md), [i18n.md](i18n.md), [frontend-testing.md](frontend-testing.md).

## 1. Rules

1. **Build from the kit.** A domain component composes `shared/ui` components; it does not restyle raw HTML when a kit component exists. Extract a component the second time you need it (CLAUDE.md rule 4): typed props, `data-testid` passthrough, no hard-coded strings, a small test, export from `shared/ui/index.ts`.
2. **No user-visible text of its own.** Kit components take already-translated `ReactNode` props. The only strings they own are translated defaults from `common` (`buttons.cancel`, `buttons.confirm`, `a11y.loading`, `table.empty`, `a11y.*`). See [i18n.md](i18n.md).
3. **Style with design tokens and the classes of `design.css`** (`btn`, `chip`, `banner`, `stage`, `timer`, `field`, `t`, `tabs`, `kv`, `seal`...). Colors come from CSS variables in `shared/styles/tokens.css` so dark mode works.
4. **Test ids.** Every kit component forwards `data-testid` to its root (or the element named in the table). Convention: `<domain>-<element>` in kebab-case; kit-level ids that exist by default are listed below. Details in [frontend-testing.md](frontend-testing.md).
5. **Machine-readable data attributes** keep tests independent of language and formatting: `Money` -> `data-cents`, `Countdown` -> `data-remaining-ms` and `data-ended`, `Toast` -> `data-tone`, `StatusSeal` -> `data-tone`.
6. Helper `cx(...)` (`shared/lib/cx.ts`) joins class names.

Import everything from `@/shared/ui` (kit) or `@/shared/layout` (chrome).

## 2. Kit (`shared/ui`)

### Actions and feedback

| Component | Props | Variants / behavior | Default test ids |
|---|---|---|---|
| `Button` | `variant`, `size`, `block`, `loading`, all `<button>` attributes; `ref` forwarded | Variants `dark` (default) / `outline` / `gold` / `ghost` / `danger`; sizes `sm` / `md` (default) / `lg`; `loading` shows a `Spinner`, sets `aria-busy` and disables the button; `type` defaults to `button` | none (pass `data-testid`) |
| `ButtonLink` | `variant`, `size`, `block`, all React Router `Link` props | A router link styled as a button (`buttonClass()` is exported for custom anchors) | none |
| `Chip` | `tone`, `<span>` attributes | Tones `default` / `live` / `ok` / `warn` / `bad` / `dark` | none |
| `Banner` | `tone`, `title`, `action`, `<div>` attributes | Tones `ok` / `warn` / `bad` / `info` (default); `role="alert"` for `bad` and `warn`, `role="status"` otherwise; `action` renders after the message (for example a retry button) | none |
| `Spinner` | `size` (`sm` / `lg`), `label`, `className` | `role="status"`, hidden text label (default `a11y.loading`) | none |
| `Skeleton` | `width`, `height`, `<div>` attributes | Decorative (`aria-hidden`); pair with an `aria-busy` region | none |
| `ToastProvider` + `useToast()` | `show({ tone, title, message, durationMs })`, `success(message, title?)`, `error(message, title?)` | Tones `info` / `ok` / `bad`; 5 s default; auto-dismiss pauses on hover/focus; region always mounted (`aria-live="polite"`); `bad` uses `role="alert"`; `useToast` throws outside the provider | `toast-region`, `toast` (with `data-tone`) |
| `Modal` | `open`, `onClose`, `title`, `children`, `actions`, `dismissible` | Portal to `body`, `role="dialog"`, `aria-modal`, labelled by the title; focus trap, Escape, scroll lock and focus restore through `useDialogBehavior`; `dismissible={false}` disables Escape and backdrop close | the `data-testid` you pass (on the dialog) |
| `ConfirmDialog` | `open`, `title`, `message`, `confirmLabel`, `cancelLabel`, `confirmVariant`, `loading`, `onConfirm`, `onCancel` | Built on `Modal`; labels default to `buttons.confirm` / `buttons.cancel`; `loading` disables dismissal and shows the spinner on confirm; confirm has `data-autofocus` | `<testid>` (default base `confirm-dialog`), `<base>-cancel`, `<base>-confirm` |

### Data display

| Component | Props | Variants / behavior | Default test ids |
|---|---|---|---|
| `Stage` | `src`, `alt`, `size` (`md` / `sm`), `priority` | Item image on the soft-gold stage. Lazy by default; `priority` loads eagerly with `fetchpriority="high"`. A missing or broken image shows a labelled fallback (BR-EXT-04) | `stage-fallback` (fallback only) |
| `Money` | `cents`, `<span>` attributes | Formats integer BRL cents with the active language | `data-cents` attribute |
| `Countdown` | `endsAt` (ISO), `label`, `badge`, `hotBelowMs` (60 000), `variant` (`box` / `inline`), `onEnd` | Follows the **server clock**. `box` = dark timer from the design with `role="timer"`, digits turn red under `hotBelowMs`, polite announcements only for "last minute" and "ended"; `inline` = plain text. `onEnd` fires once when a running countdown reaches zero | `countdown-announcer` (box only); attributes `data-remaining-ms`, `data-ended` |
| `StatCard` | `label`, `value`, `tone` (`default` / `dark`), `hint` | Number tile (wallet, seller panel) | none |
| `KeyValueList` | `items: { label, value, 'data-testid' }[]` | `<dl class="kv">`; each item can carry a test id on its `<dd>` | none |
| `SectionHeader` | `label`, `title`, `as` (`h1` / `h2` / `h3`), `action` | Gold small label above the title; `as` changes the semantic level only | none |
| `StatusSeal` | `tone` (`ok` / `bad`), `title`, `description` | Big verdict seal (audit "Intact" / "Tampered"); `role="status"` | `data-tone` attribute |
| `EmptyState` | `title`, `description`, `icon`, `action` | Centered empty block | none |
| `DataTable<T>` | `columns` (`{ key, header, render, align, className }`), `rows`, `rowKey`, `loading`, `loadingRows` (3), `empty`, `rowClassName`, `rowTestId`, `caption` | Skeleton rows while loading; empty row with translated default (`table.empty`); `align: 'right'` gives the numeric style; `caption` is screen-reader only; `aria-busy` while loading | `<testid>` (table), `<testid>-empty` |

### Navigation

| Component | Props | Behavior | Default test ids |
|---|---|---|---|
| `Tabs<T>` | `items` (`{ id, label, count, 'data-testid' }`), `value`, `onChange`, `aria-label`, `panelId` | WAI-ARIA tabs with automatic activation, roving `tabindex`, Left/Right (wrapping), Home, End; `panelId` adds `aria-controls` to every tab | per-tab ids you pass |
| `Pagination` | `page` (1-based), `pageCount` or `total` + `pageSize`, `onChange` | Renders nothing for one page; numbers with ellipsis gaps (`pageWindow`); `aria-current="page"` | `pagination` (default) with `-prev`, `-next`, `-page-<n>` |

### Forms

| Component | Props | Behavior | Default test ids |
|---|---|---|---|
| `FormField` | `label`, one control as `children`, `error`, `hint`, `required`, `className`, `data-testid` | Generates the control `id` and injects `id`, `aria-invalid`, `aria-describedby` and `invalid` into the child; `error` is an i18n key or `{ key, values }` translated by the field; the error uses `role="alert"`; hint hides while an error shows | `<testid>` (wrapper), `<testid>-error` |
| `Input`, `Select`, `Textarea` | native attributes + `invalid` (injected by `FormField`) | Class `input`, `err` when invalid; `ref` forwarded | passthrough to the element |
| `MoneyInput` | `valueCents`, `onChangeCents`, `invalid`, input attributes | Text field with a currency symbol (`currencySymbol(locale)`); accepts `1.234,56`, `1,234.56`, `1234.56`; reports integer cents or `null`; resyncs when the parent changes the value (quick amounts) without overwriting equivalent typed text; `data-testid` goes to the inner `<input>` | passthrough to the inner input |

### Hooks and helpers used by the kit

| Helper | Where | Purpose |
|---|---|---|
| `useDialogBehavior(ref, { active, onEscape, initialFocus, restoreFocus, lockScroll })` | `shared/lib/useDialogBehavior.ts` | Focus trap, Escape (top-most dialog only), scroll lock, focus restore. Shared by `Modal` and `NavDrawer` |
| `useCountdown`, `useServerNow`, `useServerClock` | `shared/lib/serverClock.ts` | Server-clock time for `Countdown` and pages |
| `useLocale()` | `shared/i18n` | Active locale for `Intl` |
| `useMediaQuery(query)`, `prefersReducedMotion()` | `shared/lib/useMediaQuery.ts` | Responsive header, smooth scroll decision |
| `useTheme()` | `shared/lib/theme.ts` | Theme state ([web-architecture.md](web-architecture.md#7-theme-and-dark-mode)) |
| `usePageTitle(title, description)` | `shared/lib/pageTitle.ts` | `<title>` and meta description |
| `useToast()` | `shared/ui/Toast.tsx` | Imperative toasts |

### Usage examples

```tsx
import { Banner, Button, ConfirmDialog, DataTable, FormField, Money, MoneyInput } from '@/shared/ui';
import { translateError } from '@/shared/i18n';

// A form field with a translated error key and a money input in cents
<FormField label={t('deposit.amountLabel')} error={error} hint={t('deposit.hint', { max })} data-testid="payments-deposit-field">
  <MoneyInput valueCents={cents} onChangeCents={setCents} data-testid="payments-deposit-input" />
</FormField>

// A submit button with a spinner while the mutation runs
<Button type="submit" variant="dark" loading={deposit.isPending} data-testid="payments-deposit-submit">
  {t('deposit.submit')}
</Button>

// An API error rendered by code, with a retry action
<Banner tone="bad" action={<Button size="sm" variant="outline" onClick={refetch}>{t('common:buttons.retry')}</Button>}>
  {translateError(t, error)}
</Banner>

// Money and tables
<Money cents={lot.currentBidCents} data-testid="auctions-price-current" />
<DataTable
  data-testid="payments-ledger"
  rows={entries}
  rowKey={(e) => e.id}
  columns={[{ key: 'amount', header: t('ledger.amount'), align: 'right', render: (e) => <Money cents={e.amountCents} /> }]}
/>

// Confirmation before a destructive action
<ConfirmDialog open={open} title={t('cancel.title')} confirmVariant="danger" loading={mutation.isPending}
  onConfirm={confirm} onCancel={close} data-testid="auctions-seller-cancel-dialog" />
```

## 3. Layout (`shared/layout`)

| Component | Props | Behavior | Test ids |
|---|---|---|---|
| `PageShell` | `children`, `title?`, `description?` (already translated) | Skip link + `Header` + `<main id="main" tabIndex={-1}>` + `Footer`; sets `<title>` ("Title · Site") and meta description via `usePageTitle`; focuses `<main>` after an in-app navigation | `page-*` roots are set by pages |
| `Header` | none | Role-aware by **permission**. Desktop: logo, search, language switcher, theme toggle, sign in/up (visitor) or seller-panel link + balance + bell + user menu, then a sub-navigation bar. At <= 860 px (`HEADER_COMPACT_QUERY`): logo, balance chip, bell and hamburger opening `NavDrawer`; only one variant renders | `layout-header`, `layout-logo`, `layout-nav`, `layout-nav-<home\|auctions\|my-bids\|wallet\|seller\|new-lot>`, `layout-sign-in`, `layout-sign-up`, `layout-seller-panel`, `layout-menu-toggle` |
| `BalanceChip` | none | Available balance linking to `/wallet`; same-size placeholder while loading, nothing on error | `layout-balance`, `layout-balance-value` (`data-cents`), `layout-balance-pending` |
| `UserMenu` | `user` | WAI-ARIA menu button (ArrowDown opens, arrows/Home/End move, Escape closes); items by permission (wallet, my bids, seller panel) and sign out | `layout-user-menu`, `layout-sign-out` |
| `NotificationBell` | none | Session notification list (`shared/lib/notifications.ts`, max 20), unread dot, opening marks all read; entries are i18n keys translated at render time | `layout-notifications`, `layout-notifications-dot`, `layout-notifications-panel` |
| `LanguageSwitcher` | none | `en` / `pt-BR` toggle group with `aria-pressed`; accessible name "EN English" | `language-switcher`, `language-switcher-en`, `language-switcher-pt-BR` |
| `ThemeToggle` | none | Light/dark button with `aria-pressed` | `layout-theme-toggle` |
| `HeaderSearch` | `onDone?` | Search form shared by bar and drawer; navigates to `/auctions?q=...` | `layout-search` |
| `NavDrawer` | `id`, `nav`, `onClose` | Modal side panel (search, navigation, account actions, language, theme) using `useDialogBehavior` | `layout-drawer`, `layout-drawer-backdrop`, `layout-drawer-close` |
| `Footer` | none | Links by permission, copyright | `layout-footer` |
| `ErrorBoundary` | `children` | Catches render errors; retry button re-renders the subtree | `error-boundary`, `error-boundary-retry` |
| `ForbiddenPage` | none | Full page for a signed-in user without the permission | `page-forbidden` |
| `NotFoundPage` | none (default export, lazy) | 404 page with a link home | `page-not-found`, `not-found-home` |
| `useNavEntries()` | none | Navigation entries by permission (never by role name) | ids in `NavEntry.testId` |
| `useDismissable(container, trigger, open, close)` | refs + state | Closes header popups on outside press, Escape (focus back to trigger) and focus-out | none |

## 4. Domain components

Domain components live in `domains/<domain>/components`, compose the kit and are owned by their domain folder (the **owner**). Other domains use only what `domains/<domain>/index.ts` exports (marked "public" below).

### auth (owner: `domains/auth`)

| Component | Public | Purpose | Test ids |
|---|---|---|---|
| `RequirePermission` | yes | Route guard: visitors to `/sign-in?next=`, users without the permission see `forbidden` | `auth-guard-loading`, `auth-forbidden` |
| `AuthLayout` | no | Split screen of sign-in/sign-up (art + form) | none |
| `SignInForm` | no | Sign-in with zod validation, `next` redirect, error banner | `auth-sign-in-form`, `auth-email`, `auth-password`, `auth-submit`, `auth-error`, `auth-switch-link` |
| `SignUpForm` | no | Sign-up with the role selector (`GET /auth/roles`) | `auth-sign-up-form`, `auth-display-name`, `auth-role-loading`, `auth-roles-error` (+ sign-in ids) |
| `RoleSelector` | no | Segmented control for the account type; labels from `auth:roles.<name>` | `auth-role`, `auth-role-<role>` |

### payments (owner: `domains/payments`)

| Component | Public | Purpose | Test ids |
|---|---|---|---|
| `WalletSummary` | yes | Total / committed / available tiles (available = total - committed) | `payments-summary`, `payments-total`, `payments-committed`, `payments-available` (+ `-value`, `-skeleton`) |
| `DepositForm` | yes | Simulated deposit with quick amounts (`QUICK_DEPOSITS_CENTS`), client validation, idempotency key | `payments-deposit`, `payments-deposit-form`, `payments-deposit-input`, `payments-deposit-submit`, `payments-deposit-quick-<cents>`, `payments-deposit-error`, `payments-deposit-field` |
| `LedgerTable` | yes | Paginated movements, newest first | `payments-ledger`, `payments-ledger-type`, `payments-ledger-amount`, `payments-ledger-lot`, `payments-ledger-pagination`, `payments-ledger-empty-text` |
| `CommittedExplainer` | yes | What "committed" means (BR-WALLET-03/04/05) | `payments-explainer` |

### catalog (owner: `domains/catalog`)

| Component | Public | Purpose | Test ids |
|---|---|---|---|
| `ItemSearchPanel` | yes | Debounced search with every state (idle, loading, empty, API down + recent items, rate limited) and pagination | `catalog-search`, `catalog-search-input`, `catalog-search-submit`, `catalog-search-idle`, `-loading`, `-empty`, `-unavailable`, `-rate-limited`, `-error`, `-retry`, `-recent`, `catalog-results`, `catalog-results-summary`, `catalog-pagination` |
| `ItemCard` | yes | Item card with image fallback, attributes, source link and choose action | `catalog-item-card` (default), `catalog-item-title`, `catalog-item-choose`, `catalog-item-in-auction`, `catalog-item-from-previous` |
| `ItemSummary` | yes | Large summary used while creating a lot | `catalog-item-summary` (default), `catalog-item-copy-notice` |
| `ItemAttributeList` | yes | Translated attribute label/value pairs | `catalog-item-attribute-<key>` |
| `SourceLink` | yes | Credit and link to the source (BR-EXT-06) | `catalog-item-source-link` |

### auctions (owner: `domains/auctions`)

| Group | Component | Public | Purpose | Test ids |
|---|---|---|---|---|
| LotCard | `LotCard` | yes | Showcase card in three variants (live / scheduled / ended); cancelled lots look like ended | `auctions-lot-card` (default; with `-badge`, `-countdown`, `-bid`, `-bid-count`, `-link`, `-title`, `-action`, `-result`) |
| | `LotGrid`, `LotGridSkeleton` | yes | Responsive grid and its placeholder | `auctions-lot-grid`, `auctions-lot-grid-skeleton` |
| | `PseudonymLabel` | yes | "Bidder 7F3A" / "Licitante 7F3A" (BR-PRIV-02) | `data-pseudonym` |
| home | `FeaturedLot`, `WelcomeHero`, `FeaturedLotSkeleton` | no | Hero for the live lot ending soonest (`pickFeaturedLot`) or a welcome block | `auctions-home-hero`, `-hero-title`, `-hero-bid`, `-hero-countdown`, `-hero-bid-action`, `auctions-home-welcome` |
| | `LotSection` | no | Home section (live / scheduled / ended): grid, skeleton, empty | `auctions-home-section-<area>`, `-grid-<area>`, `-empty-<area>`, `-see-all-<area>` |
| | `HowItWorks` | no | Four-step explainer | `auctions-home-how`, `auctions-home-step-<signUp\|deposit\|bid\|receipt>` |
| showcase | `FilterBar` | no | Optional filters: text (debounced 400 ms), price range, "ends within" | `auctions-showcase-filters`, `-search`, `-min`, `-max`, `-within`, `-clear` |
| room | `AuctionTimer` | no | Server-clock countdown with extension badge and cap note (BR-TIME-01/02) | `auctions-room-timer`, `-extension-badge`, `-extended-total`, `-cap-note` |
| | `PriceBox` | no | Current bid, minimum, increment, count | `auctions-price-box`, `-current`, `-min`, `-increment`, `-count` |
| | `BidForm` | no | Bid input with quick amounts, error by code, blocked reasons, disabled while reconnecting | `auctions-bid-form`, `-input`, `-submit`, `-error`, `-blocked`, `-min`, `-available`, `-balance`, `-deposit-link` |
| | `ViewerStatusBanner` | no | NONE / LEADING / OUTBID / WON / LOST with rank | `auctions-viewer-status` (`data-status`, `data-rank`) |
| | `BidHistory` | no | Newest-first history by pseudonym | `auctions-bid-history`, `auctions-bid-history-section` |
| | `ConnectionChip` | no | real time / connecting / reconnecting / polling | `auctions-connection` (`data-state`) |
| | `LotGallery` | no | Image, attributes, source and credit | `auctions-room-gallery`, `-image`, `-attributes`, `-attribute-<key>`, `-source`, `-source-link`, `-credit` |
| | `ResultPanel` | no | Outcome of a closed or cancelled lot, receipt link | `auctions-result-panel`, `-amount`, `-receipt-link`, `-receipt-pending`, `-copy-link`, `auctions-room-cancelled` |
| | `AuditLink`, `CopyLinkButton`, `RoomSkeleton` | no | Link to the public audit, copy-to-clipboard button, loading layout | `auctions-audit-link`, `auctions-room-skeleton` |
| receipt | `ReceiptCard` | no | Public receipt (pseudonym only) with fingerprint and copy link | `auctions-receipt`, `-title`, `-code`, `-amount`, `-issued-at`, `-seller`, `-winner`, `-bid-count`, `-fingerprint`, `-copy`, `-audit`, `-privacy` |
| my-bids | `MyBidsList`, `MyBidRow`, `MyBidStatusChip` | no | Tabs content: rows with status, rank, countdown and actions | `auctions-my-bids-list`, `-empty`, `-loading`, `-error`, `-retry`, `auctions-my-bid-row`, `-status`, `-title`, `-countdown`, `-receipt`, `-audit-link`, `-room-link` |
| seller | `NewLotSteps` | yes | 3-step indicator search / conditions / review | `auctions-new-lot-steps`, `auctions-new-lot-step-<key>` |
| | `LotConditionsForm` | no | Price, increment, start mode, schedule, end, description (BR-LOT-02..04) | `auctions-new-lot-form`, `-starting-bid`, `-min-increment`, `-start-now`, `-start-scheduled`, `-start-mode`, `-duration`, `-timezone-note`, `-description`, `-start-date`... |
| | `LotReviewSummary` | no | Read-only summary with explicit time zone | `auctions-review-summary`, `-item`, `-starts-at`, `-ends-at`, `-duration`... |
| | `SellerLotsTable`, `SellerStats`, `CancelLotDialog` | no | Seller panel table, totals, cancel confirmation | `auctions-seller-table`, `-state`, `-bid-count`, `-result`, `-audit`, `-cancel`, `auctions-seller-stats`, `-stat-<name>`, `auctions-seller-cancel-dialog` |
| | `SegmentedControl<T>`, `MissingDraft` | no | Two-way toggle (radio semantics, arrow keys); shown when a wizard step opens without its draft | `auctions-new-lot-missing`, `-missing-action` |

### audit (owner: `domains/audit`)

| Component | Public | Purpose | Test ids |
|---|---|---|---|
| `AuditSeal` | yes | Verdict seal Intact / Tampered with first broken entry and check time | `audit-seal` (`data-status`), `audit-seal-text`, `audit-verified-at` |
| `AuditEntryTable` | yes | Entries with per-row verification chip | `audit-entry-table`, `audit-entry-seq`, `audit-entry-chip`, `audit-entry-amount`, `audit-first-broken` |
| `AuditEventLabel` | yes | Sentence built from entry `type` and `meta` | `audit-event-label` (`data-type`, `data-pseudonym`) |
| `AuditLotHeader` | yes | Audited lot: image, title, conditions, link to the room | `audit-lot`, `audit-lot-title`, `audit-lot-state`, `audit-lot-conditions`, `audit-room-link` |
| `AuditResult` | yes | One-line final result | `audit-result` (`data-state`, `data-outcome`) |
| `AuditExplainer` | yes | What the verification covers + privacy note | `audit-explainer`, `audit-privacy` |

### security (owner: `domains/security`)

No components; `VerificationFailedPage` (test ids `page-verification-failed`, `security-retry`, `security-back`, `security-still-failing`, `security-reason-code`) and `retryVerification()`.

## 5. Page roots

| Test id | Page |
|---|---|
| `page-home`, `page-showcase`, `page-room`, `page-audit`, `page-receipt` | auctions / audit public pages |
| `page-sign-in`, `page-sign-up` | auth |
| `page-wallet` | payments |
| `page-my-bids`, `page-seller-panel`, `page-new-lot`, `page-review-lot` | auctions (private) |
| `page-item-search` | catalog |
| `page-verification-failed` | security |
| `page-forbidden`, `page-not-found`, `page-loading` | layout / router fallback |

## 6. Adding to the kit

1. Create `shared/ui/<Name>.tsx` with a typed props interface (extend the native element attributes and spread `...rest` so `data-testid` and `aria-*` pass through).
2. No literal text: accept `ReactNode` props or use a translated default from `common`.
3. Export the component and its prop types from `shared/ui/index.ts`.
4. Add a test next to the others (`ui.display.test.tsx`, `ui.forms.test.tsx`, `ui.a11y.test.tsx`) using `renderWithProviders`.
5. Document it in this file.
