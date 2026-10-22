# ADR-011: English code and API, bilingual UI via i18n

- Status: Accepted
- Date: 2026-10-22

## Context

The product is described in Portuguese for the business audience, and the interface must serve Brazilian and international users (English and Brazilian Portuguese). Code is read by a broader group of engineers and reviewers. Mixing languages in identifiers, messages and API contracts makes the code harder to read, and translating in the API would couple every client to the server's language handling.

## Decision

- **Everything in code is English**: identifiers, comments, commit messages, test names, database columns, log messages, and **API responses** (messages, enums, error codes, attribute keys). No Portuguese in `apps/` and `packages/`. (Product docs are Portuguese under `docs/product`, engineering docs are English under `docs/engineering`; `docs/product/glossary.md` maps PT terms to code identifiers.)
- **The API speaks only English.** Errors are `{ code, message, data }` where `code` is the stable contract and `message` an English default. Domain values that need display text are language-neutral keys: item attributes are `{ key, value }`, pseudonyms are 4-character codes, states and statuses are enums.
- **The UI is bilingual (`en`, `pt-BR`) with i18next.** Every user-visible string lives in locale files, never in components; the web translates by `code`/keys (`errors.<CODE>`, `lotState.LIVE`, `catalog:attributes.<key>`, `auctions:bidderPseudonym`), using `data` for interpolation. Every key must exist in both languages, enforced by a parity test. Money and dates are formatted with `Intl` in the active language. Language choice persists and defaults from the browser with `en` as the fallback.
- Tests that assert text use the `en` locale or, better, stable test ids and enums.

## Consequences

Positive:

- One language in the codebase and logs; stable machine-readable errors; any client (web, scripts, E2E, third parties) can localize independently.
- Adding a language is a locale-file change, no API change.

Negative:

- Some API field messages (zod validation messages, lot validation messages) are English text that the web must map by `field` + `code` rather than display verbatim.
- Contributors must remember never to hard-code UI text and to keep both locale files in sync (parity test is the safety net).
- A few legacy artifacts do not yet follow the rule (for example a Portuguese comment in `apps/api/jest.config.js` and in `apps/api/.env.example`).

## Alternatives considered

- **Translate in the API (`Accept-Language`):** couples server and UI copy, complicates caching and tests.
- **Portuguese code and API:** matches the business documents but narrows the audience of the codebase.
- **UI in a single language:** simpler, but the product explicitly requires both.
