# Guia para agentes (convenções de implementação em paralelo)

Leia `docs/ESPECIFICACAO.md` (regras), `docs/CONTRATO.md` (rotas/eventos) e `packages/shared/src` (tipos). Design: `design/index.html` e `design/screens/*.html`.

## Estrutura e donos
- `packages/shared` — contrato. Mudança só se necessária; rode `npm run build:shared` depois e AVISE no relatório (é compartilhado).
- `apps/api/src/modules/<modulo>` — um módulo Nest por feature; **cada agente só edita os módulos que lhe foram atribuídos** (e seus testes). `app.module.ts` já importa todos os módulos; não edite.
- `apps/api/prisma/schema.prisma` — já completo. Se faltar algo, crie uma NOVA migração (`npx prisma migrate dev --create-only --name x`) e avise; não edite a migração `init`. Depois rode `npm run db:template -w @leiloes/api` para atualizar o banco-modelo dos testes.
- `apps/web/src/pages/**`, `apps/web/src/features/<feature>` — uma página/feature por agente. Rotas já registradas em `App.tsx` (não edite). Componentes compartilhados (`src/components`, `src/lib`): só acrescente, não quebre assinaturas.
- `e2e/` — specs em `e2e/tests/<grupo>/*.spec.ts`; helpers em `e2e/support/` (dono: base de testes).

## Regras de código (back)
- Dinheiro em **centavos**; tempo SEMPRE via `ClockService.now()` (nunca `new Date()`/`Date.now()` em regra).
- Erros de negócio: `throw new AppError('CODIGO', dados?)`. Validação de entrada: `ZodPipe(schema)` com os schemas de `@leiloes/shared`.
- Proteção: `@RequirePermission(PERMISSIONS.X)` / `@RequireLogin()`; usuário via `@CurrentUser()`. O AuthGuard e o TurnstileGuard globais são do módulo auth/turnstile (F01/F13).
- Transações e travas (evita deadlock e garante RN-LAN-08/CAR-06): dentro de `prisma.$transaction`, **primeiro** `SELECT … FOR UPDATE` na linha do lote (`$queryRaw`), **depois** nas carteiras envolvidas em ordem crescente de `userId`.
- Realtime: `RealtimeService.emitToLot/emitToUser` (global, sem efeito se não houver servidor). Emita DEPOIS do commit.
- Texto de erro/UI em pt-BR.

## Interfaces entre módulos (implemente exatamente estas assinaturas)
- `WalletService` (wallet): `getWallet(userId, db?)`; `commit(tx, userId, cents, lotId, desc)` (lança LANCE_SALDO_INSUFICIENTE{availableCents,missingCents}); `release(tx, userId, cents, lotId, desc)`; `settle(tx, {winnerId, sellerId, cents, lotId})` (vencedor: committed−=c, total−=c, entry SETTLEMENT_DEBIT; leiloeiro: total+=c, entry SETTLEMENT_CREDIT); `deposit(userId, cents, idempotencyKey?)`; `entries(userId, page)`; `emitWallet(userId)` (calcula e emite `wallet:updated`).
- `AuditService` (audit): `append(tx, lotId, type: 'BID'|'EXTENSION'|'CANCELLED'|'CLOSED', payload, at)` — o chamador já segura a trava do lote; calcula seq, prevHash e hash (HMAC-SHA256 com `cfg().auditSecret` sobre JSON canônico) e atualiza `lots.chainHead` na mesma transação; `getAuditView(lotId): AuditView` (recalcula tudo a cada chamada); `verify(lotId)`. Payloads: BID `{bidId,bidderId,amountCents,at}` · EXTENSION `{endsAt,extendedMs,addedMs,at}` · CANCELLED `{at}` · CLOSED `{outcome,winnerId,finalCents,at}`.
- `LotsReadService` (lots, já implementado): `summary(lot)`, `getRoom(lotId, viewerId|null, db?)`.
- `BiddingService` (bidding): `placeBid(userId, lotId, amountCents, idempotencyKey?) → PlaceBidResult`.
- `SettlementService` (settlement): `closeDueLots(): Promise<number>` (idempotente, usado pelo job de 1 s, na subida e por `/test/run-closer`); `closeLot(lotId)`.
- `CatalogService` (catalog): `search`, `getItem(source,id)`, `recent()`, `snapshotFor(source,id)` (usado na criação do lote: devolve o item normalizado do cache/API), e o modo de simulação de teste (`setMode`).
- `AuthService` e `RbacService` JÁ IMPLEMENTADOS na base (F01 back): AuthGuard global, `/auth/*`, papéis semeados na subida; `AuthService.userFromToken(cookie)` serve o handshake do socket.
- `TurnstileService` + guard global (F13 back): agente de segurança.
- Helpers de teste prontos: `apps/api/test/helpers.ts` → `signup(t, 'licitante'|'leiloeiro')` (agent logado) e `fund(t, userId, cents)`.

## Testes (obrigatórios; RN-QLD)
- API: Jest + SWC. `npm test -w @leiloes/api` (ou `npx jest <arquivo>` dentro de apps/api). Use `createTestApp()` de `apps/api/test/app.ts` (banco isolado por suíte, a partir de `leiloes_template`). Ponha specs ao lado do código (`*.spec.ts`) ou em `apps/api/test/`.
- Web: Vitest + Testing Library. `npm test -w @leiloes/web`.
- E2E: Playwright (`npm test -w @leiloes/e2e`).
- Não suba servidores e deixe rodando; se precisar de porta, use faixa 5200–5299 (web) / 3200–3299 (api). Não rode `npm install` na raiz; para pacote novo: `npm install <pkg> -w <workspace>` e avise.
- Antes de terminar: `npx tsc --noEmit` no workspace tocado + testes verdes.

## Relatório final de cada agente
Arquivos criados/alterados, decisões, limitações, comandos que passaram, e QUALQUER mudança em `packages/shared` ou no schema.
