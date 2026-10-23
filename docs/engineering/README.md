# Engineering documentation

Casa Aurea Leiloes: an online auction house for collectible items (cards from the public Scryfall API). Auctioneers publish lots, bidders deposit a simulated balance and bid live, winners get a shareable receipt, and anyone can audit a lot's bid history. Stack: TypeScript everywhere, NestJS + Prisma + PostgreSQL (API), React + Vite (web), Socket.IO (realtime), Playwright (E2E).

These documents are written in English and describe the system **as implemented** (they were produced from the code). Product documentation (Portuguese) is under `docs/product`; delivery tracking under `docs/delivery`.

## Index

| Document | What it covers |
|---|---|
| [architecture.md](architecture.md) | Domain map and component diagram, dependency rules and known deviations, layers, request lifecycle, ER diagram and constraints, public service interfaces, locking order, configuration, extraction path to services, scaling notes |
| [domains.md](domains.md) | One section per domain: responsibility, public services (signatures), routes, tables, events, tests, owner folder |
| [api-reference.md](api-reference.md) | Every route with access rules and real request/response examples, plus the error code table with HTTP statuses and `data` payloads |
| [api-contract.md](api-contract.md) | Behavioral conventions of the API (session, Turnstile, idempotency, permissions, realtime summary, test endpoints) |
| [rbac.md](rbac.md) | Roles and permissions as data, guard behavior, how to add a role or permission (SQL and seed), tests |
| [realtime.md](realtime.md) | Socket.IO protocol: handshake, rooms, events and payloads, reconnection, visitor polling, isolation, sequence diagrams |
| [security-turnstile.md](security-turnstile.md) | Cloudflare Turnstile: write token vs read pass, headers and cookies, failure reasons, fail-closed, test keys, local/E2E setup, threat notes |
| [audit-integrity.md](audit-integrity.md) | The HMAC hash chain, what each tampering does to the verdict, SQL tamper recipes for evaluators, limitations |
| [bidding-and-settlement.md](bidding-and-settlement.md) | Bid decision order, locking, idempotency, anti-sniping extension with its cap, settlement atomicity, ticker, receipt |
| [testing.md](testing.md) | Test pyramid, Jest + SWC setup, E2E fixtures and gates, coverage map, how to run and add tests |
| [deploy.md](deploy.md) | Container image, environment variables, Turnstile widget setup, step-by-step deploy, seeding (maintained with the delivery work) |
| [web-architecture.md](web-architecture.md) | Front-end: folder layout mirroring the API domains, providers, routing and permission guards, data fetching and polling, realtime and server clock, Turnstile on the web, theme, accessibility, performance |
| [ui-kit.md](ui-kit.md) | Every component of `shared/ui` and `shared/layout` (props, variants, examples, test ids) and the domain component catalog |
| [i18n.md](i18n.md) | Internationalization: i18next setup, namespaces and key counts, detection and persistence, error-code translation, `Intl` formatting, the parity test, how to add a key or a language |
| [frontend-testing.md](frontend-testing.md) | Vitest setup and helpers, how E2E targets elements with test ids, test-id groups, running tests |
| [adr/](adr/README.md) | Architecture Decision Records ADR-001..012 |

Suggested reading order for a newcomer: architecture, domains, bidding-and-settlement, audit-integrity, then the rest by need. For an evaluator: README of the repository, then audit-integrity (tamper recipes), security-turnstile (keys and setup), testing (how to run).

## Source of truth

1. `packages/shared/src`: DTO types, zod schemas, routes, events, error catalog, permissions and business constants (`RULES`). In any conflict, this and the code win.
2. `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations`: the data model (the partial unique index and the wallet CHECK live in the migration SQL).
3. `docs/product/requirements.md`: business rules `BR-*` (Portuguese). Business rule IDs are cited in code comments and test names.
4. `CLAUDE.md`: working conventions of the repository.

## Quick start (local)

Prerequisites: Node.js, PostgreSQL 16 on `localhost:5432` with role `lucascosta`, databases `leiloes` (dev), `leiloes_template` (Jest) and `leiloes_e2e` (E2E; recreated automatically).

```bash
npm install
cp apps/api/.env.example apps/api/.env          # optional, see the note below
npm run build:shared                            # after any change in packages/shared
npm run db:migrate                              # prisma migrate deploy on DATABASE_URL
npm run dev:api                                 # http://localhost:3001/api
npm run dev:web                                 # http://localhost:5173
npm run db:seed -w @leiloes/api                 # optional: demo users, lots, bids and a receipt (see domains.md, Seed)
npm run db:template -w @leiloes/api             # (re)build the Jest template DB after migrations
npm test                                        # api, web and e2e
```

Note on environment: the API reads `process.env` through `cfg()` and has no dotenv loader of its own (only the Prisma CLI reads `apps/api/.env`, for `DATABASE_URL`). Every variable has a development default equal to the values in `.env.example` (including the Cloudflare test secret), so local development works without exporting anything; export variables in the shell or the process manager to change them.

More commands, test strategy and the E2E harness: [testing.md](testing.md). Turnstile keys and environment variables: [security-turnstile.md](security-turnstile.md) and the configuration table in [architecture.md](architecture.md#7-configuration).

## How to import into Notion

Everything here is plain Markdown (headings, tables, fenced code blocks, Mermaid diagrams), with no HTML.

1. In Notion open **Import** (sidebar, or the `...` menu of a page), choose **Text & Markdown**.
2. Select the files of `docs/engineering` (all `.md`, including the `adr/` folder), or zip the folder and import the `.zip`. Importing the zip keeps the folder hierarchy as nested pages.
3. Links between the documents are relative Markdown links. Notion resolves them to the imported pages when the files are imported together (folder or zip); if you import files one by one, relink them or paste the index table links again.
4. Mermaid diagrams are fenced ```` ```mermaid ```` blocks. Notion renders them as diagrams when the code block language is Mermaid; if a block arrives as plain code, set its language to **Mermaid** (the source still reads fine as text).
5. Tables import as Notion tables. Very wide tables scroll horizontally; the long `Signatures` cells in [architecture.md](architecture.md) are the widest.
6. Heading anchors (`#...`) used in some links are generated by GitHub rules; in Notion they may open the page instead of scrolling to the section.

## Maintenance

- Update the matching document in the same change that alters behavior (routes, error codes, schema, events, constants).
- Keep examples consistent with `packages/shared`; regenerate them from a running instance when shapes change.
- When a deviation listed in [architecture.md](architecture.md#known-deviations-from-the-rules-above) is fixed, remove it there and in the documents that mention it (`bidding-and-settlement.md`, `testing.md`, `api-reference.md`, ADR-012).
