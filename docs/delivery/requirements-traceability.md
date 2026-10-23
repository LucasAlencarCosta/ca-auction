# Matriz de rastreabilidade e resultado da validação

> Validação independente de 2026-10-23. Complementa o [validation-report](validation-report.md) (como cada verificação foi feita, lacunas e desvios) e o [progress-tracker](progress-tracker.md). Fontes: [requirements](../product/requirements.md), [requirements-index](../product/requirements-index.md), [use-cases-and-tests](../product/use-cases-and-tests.md), [user-stories](../product/user-stories.md), [CLAUDE.md](../../CLAUDE.md).

## 0. Resumo com contagens

| Escopo | Total | ✅ Implementado | 🟡 Parcial | ❌ Ausente | ➖ N/A |
|---|---|---|---|---|---|
| Regras de negócio `BR-*` | 99 | 97 | 2 (BR-SEC-07, BR-QA-12) | 0 | 0 |
| Features F00–F13 | 14 | 13 | 1 (F11) | 0 | 0 |
| Casos de uso UC01–UC27 | 27 | 25 | 2 (UC26, UC27) | 0 | 0 |
| Histórias de usuário | 140 | 132 | 7 | 1 (US-QA-13, deploy) | 0 |
| Itens obrigatórios do desafio (§4) | 23 | 20 | 2 (README, declaração de IA) | 1 (deploy público) | 0 |
| Opcionais (§5: O1–O5) | 5 | 3 (O1, O4, O5) | 1 (O3) | 0 | 1 (O2 descartado) |
| Pedidos extras do usuário (§6) | 16 | 10 | 5 | 0 | 0 (+1 ⏳ em andamento: vídeos) |

Resultados reais das execuções (detalhe no validation-report §2):

| Verificação | Resultado |
|---|---|
| Jest + @swc/jest (`npm test -w @leiloes/api`) | 24 suítes, **335 testes: 334 passam, 1 pulado** (contrato Scryfall ao vivo, exige `RUN_LIVE=1`), 0 falhas (após as correções; o validador havia medido 21 suítes / 302 testes) |
| Vitest (`npm test -w @leiloes/web`) | 50 arquivos, **479 testes passam** (inclui paridade i18n: 32; antes 48 / 454) |
| Vitest (`npm test -w @leiloes/shared`) | 3 arquivos, **38 testes passam** (rules, money, contrato; pacote antes sem testes) |
| Typecheck web / api / e2e / shared | sem erros |
| Build (api via tsc, web via vite, em diretório temporário) | OK |
| Playwright | **383 testes em 29 arquivos enumerados** (`playwright test --list`) e tipados; **não executados pelo validador** (as pilhas E2E estavam em uso) |
| Docker | `docker compose config` válido; **build da imagem não verificado** (daemon do Docker parado) |
| Vídeos | em produção por outros agentes (ver §5) |

Legenda: ✅ implementado e com teste; 🟡 parcial (ver nota); ❌ ausente; ➖ não se aplica. "Implementação" e "Testes" são os arquivos que **citam** a regra (`BR-*` em comentário ou título de teste, extraídos por varredura) mais, em *itálico*, evidências que encontrei lendo o código/teste quando a regra não é citada. Caminhos: `domínio/arquivo` dentro de `apps/api/src/domains`, `web:` = `apps/web/src`, `contract:` = `packages/shared/src`; E2E = arquivo em `e2e/tests`.

## 1. Regras de negócio

### BR-USER — Conta e acesso

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-USER-01` | Dois papéis distintos: leiloeiro vende, licitante compra | ✅ | `shared/permissions.ts` (DEFAULT_ROLES)<br>`auth/application/rbac.service.ts` | `auth/auth.spec.ts`<br>`auctions/bidding.spec.ts` | `uc01-sign-up` |  |
| `BR-USER-02` | Cadastro com nome, e-mail, senha e papel público; um e-mail = uma conta = um papel | ✅ | `auth/application/auth.service.ts` (register)<br>`auth/presentation/auth.controller.ts` | `auth/auth.spec.ts` | `uc01-sign-up` | E-mail único e sem diferenciar maiúsculas (E2E). |
| `BR-USER-03` | Login mantém sessão; áreas restritas exigem login e papel, com mensagem e destino úteis | ✅ | `web:RequirePermission.tsx` | *auth.spec.ts: "uses a single message for wrong credentials and keeps the session"* | `uc01-sign-up`<br>`uc02-login`<br>`uc03-role-access` |  |
| `BR-USER-04` | Sem recuperação de senha | ✅ | `auth/presentation/auth.controller.ts` (ausência deliberada) | `auth/auth.spec.ts` ("no admin, role-management or password-recovery route") | `uc02-login` | Requisito negativo: provado por teste Jest que enumera as rotas do Express e por E2E (sem link "esqueci a senha"). |

### BR-WALLET — Carteira

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-WALLET-01` | Disponível = total − comprometido | ✅ | `payments/payments.service.ts`<br>`payments/wallet.ts`<br>`web:WalletSummary.tsx` | `payments/wallet-rules.spec.ts`<br>`web:WalletSummary.test.tsx` | `settlement/ui.ts`<br>`uc05-wallet-statement` |  |
| `BR-WALLET-02` | Depósito simulado: valor > 0, 2 casas, crédito imediato | ✅ | `payments/payments.service.ts`<br>`payments/wallet.ts`<br>`web:depositValidation.ts` +3 | `payments/payments.spec.ts`<br>`payments/wallet-rules.spec.ts`<br>`web:depositValidation.test.ts` +1 | `uc04-deposit` |  |
| `BR-WALLET-03` | Ao liderar, o lance atual fica comprometido | ✅ | `auctions/bidding.service.ts`<br>`payments/payments.service.ts`<br>`web:ViewerStatusBanner.tsx` +1 | `auctions/bidding.spec.ts`<br>`seed/seed.spec.ts` | `uc12-place-bid`<br>`uc13-leading-outbid`<br>`uc05-wallet-statement` |  |
| `BR-WALLET-04` | Ao ser superado, o valor volta ao disponível imediatamente | ✅ | `auctions/bidding.service.ts`<br>`payments/payments.service.ts`<br>`web:ViewerStatusBanner.tsx` +1 | `auctions/bidding.spec.ts` | `uc13-leading-outbid`<br>`uc05-wallet-statement` |  |
| `BR-WALLET-05` | Lance só aceito se o valor integral couber no disponível | ✅ | `auctions/bidding.service.ts`<br>`payments/payments.service.ts`<br>`payments/wallet.ts` +1 | `auctions/bidding-concurrency.spec.ts`<br>`auctions/bidding.spec.ts`<br>`payments/payments.spec.ts` +1 | `uc12-place-bid`<br>`uc13-leading-outbid`<br>`uc05-wallet-statement` |  |
| `BR-WALLET-06` | Total e disponível nunca negativos, mesmo com lances simultâneos | ✅ | `prisma/migration.sql`<br>`auctions/bidding.service.ts`<br>`payments/payments.service.ts` | `auctions/bidding-concurrency.spec.ts`<br>`auctions/bidding.spec.ts`<br>`payments/payments.spec.ts` | `uc13-leading-outbid`<br>`uc05-wallet-statement` |  |
| `BR-WALLET-07` | Todo movimento aparece no extrato (data, tipo, valor) | ✅ | `payments/payments.service.ts`<br>`payments/wallet.ts`<br>`seed/scenario.ts` +2 | `auctions/bidding.spec.ts`<br>`payments/payments.spec.ts`<br>`payments/wallet-rules.spec.ts` +2 | `uc04-deposit`<br>`uc05-wallet-statement` | Decisão documentada (D6, requirements.md): o crédito do leiloeiro é gravado no extrato (SETTLEMENT_CREDIT), mas o leiloeiro não tem `wallet.view` nem tela de carteira; vê o recebido no total do painel. Extrato separado do leiloeiro fora do escopo; liberar é 1 INSERT em RolePermission. |
| `BR-WALLET-08` | Leiloeiro recebe o crédito dos arremates; painel mostra o total recebido | ✅ | `payments/payments.service.ts`<br>`web:sellerPanel.ts`<br>`web:SellerStats.tsx` | `web:SellerPanelPage.test.tsx`<br>*lots-seller-panel.spec.ts: "total received from SOLD lots only"*<br>*settlement.spec.ts: "the seller receives 100%"* | `uc09-panel-results`<br>`uc05-wallet-statement` |  |

### BR-LOT — Lote

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-LOT-01` | Todo lote nasce de um item externo, com cópia completa guardada | ✅ | `prisma/schema.prisma`<br>`auctions/lots.service.ts`<br>`catalog/catalog.service.ts` +1 | `auctions/lots-create.spec.ts`<br>`catalog/catalog.spec.ts` | `uc07-create-lot` |  |
| `BR-LOT-02` | Obrigatórios: item, lance inicial, incremento, início e fim; descrição opcional | ✅ | `auctions/lots.service.ts`<br>`web:lotCreateValidation.ts`<br>`web:LotConditionsForm.tsx` +1 | `web:lotCreateValidation.test.ts`<br>`web:NewLotPage.test.tsx`<br>*lots-create.spec.ts: "rejects a malformed body with VALIDATION_FAILED"* | `uc07-create-lot` |  |
| `BR-LOT-03` | Validações: lance e incremento > 0, fim > início, início não passado, duração ≥ 5 min | ✅ | `auctions/lots.service.ts`<br>`contract:rules.ts`<br>`web:lotCreateTime.ts` +3 | `auctions/lots-create.spec.ts`<br>`web:lotCreateValidation.test.ts`<br>`web:NewLotPage.test.tsx` | `uc07-create-lot` |  |
| `BR-LOT-04` | Sem rascunho; publicar com "Começar agora" ou "Agendar"; fuso explícito na revisão | ✅ | `auctions/lots.service.ts`<br>`web:lotCreateTime.ts`<br>`web:LotConditionsForm.tsx` +3 | `auctions/lots-create.spec.ts`<br>`web:NewLotPage.test.tsx`<br>`web:ReviewLotPage.test.tsx` | `uc28-language`<br>`uc07-create-lot` |  |
| `BR-LOT-05` | Estados Agendado / Ao vivo / Encerrado / Cancelado; mudança por tempo é automática | ✅ | `auctions/lot-filters.ts`<br>`auctions/viewer-standing.ts`<br>`contract:rules.ts` +1 | `auctions/bidding.spec.ts`<br>`auctions/lots-showcase.spec.ts`<br>`auctions/settlement-receipts.spec.ts` +1 | `uc15-closing`<br>`uc10-showcase` |  |
| `BR-LOT-06` | Cancelados fora da vitrine; link direto mostra "lote cancelado" | ✅ | `auctions/showcase.service.ts` | `auctions/lots-cancel.spec.ts`<br>`auctions/lots-showcase.spec.ts` | `uc08-cancel-lot`<br>`uc10-showcase` |  |
| `BR-LOT-07` | Só o leiloeiro dono cancela, e só se não houver lances | ✅ | `auctions/lots.service.ts`<br>`web:sellerPanel.ts`<br>`web:CancelLotDialog.tsx` | `auctions/lots-cancel.spec.ts`<br>`web:SellerPanelPage.test.tsx` | `uc12-place-bid`<br>`uc08-cancel-lot`<br>`uc23-cancel-with-bids` +1 |  |
| `BR-LOT-08` | Lote com lances não pode ser cancelado (sem estorno) | ✅ | `auctions/lots.service.ts`<br>`web:sellerPanel.ts`<br>`web:SellerLotsTable.tsx` | `auctions/lots-cancel.spec.ts`<br>`auctions/lots-seller-panel.spec.ts`<br>`web:SellerPanelPage.test.tsx` | `uc08-cancel-lot`<br>`uc23-cancel-with-bids` |  |
| `BR-LOT-09` | Sem edição após publicar; revisão avisa disso | ✅ | `web:ReviewLotPage.tsx` | `web:ReviewLotPage.test.tsx` | `uc07-create-lot` |  |
| `BR-LOT-10` | Mesmo item não pode estar em dois lotes Agendados/Ao vivo; índice único parcial; "Em leilão" na busca | ✅ | `prisma/migration.sql`<br>`auctions/lots.service.ts`<br>`catalog/catalog.service.ts` +3 | `auctions/lots-create.spec.ts`<br>`catalog/catalog.spec.ts`<br>`web:ReviewLotPage.test.tsx` +2 | `e2e:cards.ts`<br>`e2e:scenarios.ts`<br>`uc06-item-search` +4 |  |
| `BR-LOT-11` | Cancelamento × primeiro lance simultâneos: vale o que chegou primeiro | ✅ | `auctions/lots.service.ts`<br>`web:sellerPanel.ts`<br>`web:CancelLotDialog.tsx` +1 | `auctions/lots-cancel.spec.ts`<br>`web:SellerPanelPage.test.tsx` | `uc08-cancel-lot`<br>`uc23-cancel-with-bids` |  |

### BR-BID — Lance

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-BID-01` | Lance só em lote Ao vivo; início inclusivo, fim vigente exclusivo; relógio do servidor | ✅ | `auctions/bid-rules.ts`<br>`auctions/bidding.service.ts`<br>`seed/scenario.ts` +1 | `auctions/bidding.spec.ts`<br>`web:roomState.test.ts` | `uc12-place-bid`<br>`uc14-extension`<br>`uc15-closing` |  |
| `BR-BID-02` | Primeiro lance ≥ lance inicial | ✅ | `auctions/bid-rules.ts`<br>`auctions/bidding.service.ts`<br>`seed/scenario.ts` +1 | `auctions/bidding.spec.ts` | `uc12-place-bid` |  |
| `BR-BID-03` | Lances seguintes ≥ lance atual + incremento mínimo | ✅ | `auctions/bid-rules.ts`<br>`auctions/bidding.service.ts`<br>`seed/scenario.ts` +1 | `auctions/bidding.spec.ts` | `uc12-place-bid` |  |
| `BR-BID-04` | Líder não pode cobrir o próprio lance | ✅ | `auctions/bid-rules.ts`<br>`auctions/bidding.service.ts`<br>`seed/scenario.ts` | `auctions/bidding.spec.ts` | `uc12-place-bid`<br>`uc22-first-access` |  |
| `BR-BID-05` | Só quem tem `bid.place`; visitante vai ao login e volta com o valor preservado | ✅ | `auctions/bidding.service.ts`<br>`web:roomState.ts`<br>`web:BidForm.tsx` | `auctions/bidding.spec.ts`<br>`web:roomState.test.ts`<br>`web:BidForm.test.tsx` | `uc12-place-bid`<br>`uc11-visitor-room` |  |
| `BR-BID-06` | Todo lance é aceito ou recusado com UM motivo; recusa não deixa rastro | ✅ | `auctions/bidding.service.ts` | `auctions/bidding.spec.ts` | `uc12-place-bid` |  |
| `BR-BID-07` | Ordem de verificação: login/papel, estado do lote, já ganhando, abaixo do mínimo, saldo | ✅ | `auctions/bid-rules.ts`<br>`auctions/bidding.service.ts`<br>`web:roomState.ts` | `auctions/bidding.spec.ts`<br>`web:roomState.test.ts` | `uc12-place-bid` |  |
| `BR-BID-08` | Simultâneos: um por vez, na ordem de chegada; o segundo é reavaliado | ✅ | `auctions/bidding.service.ts` | `auctions/bidding-concurrency.spec.ts`<br>`auctions/bidding.spec.ts` | `uc12-place-bid` |  |
| `BR-BID-09` | Reenvio acidental (`idempotencyKey`) não gera dois lances | ✅ | `auctions/bidding.service.ts`<br>`web:bidsMutations.ts` | `auctions/bidding.spec.ts` | `uc12-place-bid` |  |
| `BR-BID-10` | Cada lance aceito recebe `seq` e horário do servidor | ✅ | `auctions/bidding.service.ts`<br>`web:roomReducer.ts` | `auctions/bidding.spec.ts`<br>`web:roomReducer.test.ts` | `uc12-place-bid` |  |
| `BR-BID-11` | Posição: ranking dos licitantes pelo maior lance de cada um; 1º = líder | ✅ | `auctions/bidding.service.ts`<br>`web:roomReducer.ts`<br>`web:MyBidStatusChip.tsx` +1 | `auctions/bidding.spec.ts`<br>`web:roomReducer.test.ts` | `uc13-leading-outbid`<br>`uc16-my-bids` |  |

### BR-TIME — Tempo e prorrogação

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-TIME-01` | Lance com ≤ 2 min restantes prorroga: novo fim = fim atual + 2 min | ✅ | `auctions/bidding.service.ts`<br>`auctions/settlement.service.ts`<br>`seed/scenario.ts` +1 | `auctions/bidding-time.spec.ts`<br>`auctions/settlement.spec.ts`<br>`web:roomReducer.test.ts` +1 | `uc14-extension`<br>`uc15-closing` |  |
| `BR-TIME-02` | Soma das prorrogações ≤ 10 min (5 prorrogações); depois o fim não muda | ✅ | `auctions/bidding.service.ts`<br>`seed/scenario.ts`<br>`contract:rules.ts` +1 | `auctions/bidding-time.spec.ts`<br>`web:room.components.test.tsx` | `uc14-extension` |  |
| `BR-TIME-03` | Prorrogação registrada no histórico e avisada na sala | ✅ | `auctions/bidding.service.ts`<br>`web:roomExtension.ts`<br>`web:AuctionTimer.tsx` | `auctions/bidding-time.spec.ts`<br>`auctions/bidding.spec.ts`<br>`web:room.components.test.tsx` | `uc14-extension` |  |
| `BR-TIME-04` | Horários e contagem seguem o relógio do servidor | ✅ | `shared/clock.service.ts`<br>`contract:dto.ts`<br>`web:AuctionTimer.tsx` +2 | `auctions/bidding-time.spec.ts`<br>`web:serverClock.test.tsx` | `uc14-extension` |  |
| `BR-TIME-05` | Abertura e encerramento no horário, mesmo sem ninguém conectado | ✅ | `auctions/settlement.service.ts`<br>`auctions/settlement.ticker.ts`<br>`testing/testing.service.ts` | `auctions/lots-showcase.spec.ts`<br>`auctions/settlement-ticker.spec.ts`<br>`auctions/settlement.spec.ts` | `uc15-closing`<br>`uc10-showcase` |  |

### BR-SETTLE — Liquidação e comprovante

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-SETTLE-01` | Encerrar com líder: debita vencedor, credita leiloeiro, gera comprovante | ✅ | `auctions/settlement.service.ts`<br>`seed/scenario.ts`<br>`web:ResultPanel.tsx` | `auctions/settlement.spec.ts` | `uc11-visitor-room`<br>`uc15-closing`<br>`uc05-wallet-statement` |  |
| `BR-SETTLE-02` | Sem lances: fecha sem vencedor e sem movimentação | ✅ | `auctions/settlement.service.ts`<br>`seed/scenario.ts`<br>`web:ResultPanel.tsx` | `auctions/settlement.spec.ts` | `uc15-closing` |  |
| `BR-SETTLE-03` | Liquidação única e completa (tudo ou nada), nunca duas vezes | ✅ | `auctions/settlement.service.ts`<br>`seed/scenario.ts` | `auctions/settlement.spec.ts` | `uc15-closing` |  |
| `BR-SETTLE-04` | Liquidação não falha por saldo (já estava comprometido) | ✅ | `auctions/settlement.service.ts`<br>`seed/scenario.ts` | `auctions/settlement.spec.ts` | `uc15-closing`<br>`uc05-wallet-statement` |  |
| `BR-SETTLE-05` | Sem comissão: leiloeiro recebe 100% | ✅ | `auctions/settlement.service.ts`<br>`seed/scenario.ts` | `auctions/settlement.spec.ts`<br>`seed/seed.spec.ts` | `uc09-panel-results`<br>`uc15-closing`<br>`uc05-wallet-statement` |  |
| `BR-SETTLE-06` | Comprovante: código imprevisível, item, valor, data, leiloeiro, pseudônimo, nº de lances, auditoria, impressão digital | ✅ | `auctions/receipt-code.ts`<br>`auctions/receipts.service.ts`<br>`auctions/settlement.controller.ts` +4 | `auctions/settlement-receipts.spec.ts`<br>`seed/seed.spec.ts`<br>`web:ReceiptPage.test.tsx` | `uc16-my-bids`<br>`uc17-receipt` |  |
| `BR-SETTLE-07` | Leiloeiro vê por lote encerrado se foi arrematado e por quanto, e o total recebido | ✅ | `web:sellerPanel.ts`<br>`web:SellerStats.tsx` | `web:SellerPanelPage.test.tsx` | `uc09-panel-results` |  |

### BR-AUD — Auditoria

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-AUD-01` | Histórico público, sem login, ao vivo ou encerrado | ✅ | `audit/audit.service.ts`<br>`audit/audit.controller.ts`<br>`web:useAuditView.ts` +2 | `audit/audit.spec.ts`<br>`web:AuditEntryTable.test.tsx`<br>`web:AuditPage.test.tsx` | `uc18-audit-integrity` |  |
| `BR-AUD-02` | Selo Íntegro/Adulterado recalculado a cada acesso | ✅ | `audit/audit.service.ts`<br>`audit/chain.ts`<br>`web:useAuditView.ts` +2 | `audit/audit.spec.ts`<br>`audit/chain.spec.ts`<br>`seed/seed.spec.ts` +1 | `uc18-audit-integrity` |  |
| `BR-AUD-03` | Alteração de valor/autor/horário, remoção ou inserção detectadas, inclusive direto no banco | ✅ | `audit/chain.ts`<br>`web:AuditExplainer.tsx` | `audit/audit.spec.ts`<br>`audit/chain.spec.ts`<br>`seed/seed.spec.ts` | `uc18-audit-integrity` |  |
| `BR-AUD-04` | Remoção dos últimos lances detectada (`chainHead` amarrado ao lote e ao comprovante) | ✅ | `prisma/schema.prisma`<br>`auctions/settlement.service.ts`<br>`audit/audit.service.ts` +3 | `auctions/bidding.spec.ts`<br>`auctions/settlement.spec.ts`<br>`audit/audit.spec.ts` +2 | `uc18-audit-integrity`<br>`uc17-receipt` |  |
| `BR-AUD-05` | Quando adulterado, indica a partir de qual `seq` a sequência não é confiável | ✅ | `audit/chain.ts`<br>`contract:dto.ts`<br>`web:AuditEntryTable.tsx` +2 | `audit/audit.spec.ts`<br>`web:AuditEntryTable.test.tsx`<br>`web:AuditSeal.test.tsx` +1 | `uc18-audit-integrity`<br>`audit/ui.ts` |  |
| `BR-AUD-06` | Técnica explicada no README com passo a passo para adulterar | ✅ | `audit/audit.service.ts` (cabeçalho)<br>README.md / README.pt-BR.md<br>`docs/engineering/audit-integrity.md` | `audit/audit.spec.ts`<br>`seed/seed.spec.ts` | `uc18-audit-integrity` | Entregável documental; os 3 passos do README são automatizados em seed.spec.ts. |
| `BR-AUD-07` | Prorrogações e cancelamento fazem parte do histórico auditado | ✅ | `auctions/bidding.service.ts`<br>`auctions/lots.service.ts`<br>`audit/audit.service.ts` +2 | `auctions/bidding-time.spec.ts`<br>`auctions/bidding.spec.ts`<br>`auctions/lots-cancel.spec.ts` +3 | `uc18-audit-integrity`<br>`uc08-cancel-lot`<br>`uc15-closing` |  |
| `BR-AUD-08` | Auditoria independe da API externa | ✅ | `audit/audit.controller.ts` | `audit/audit.spec.ts` | `uc18-audit-integrity`<br>`uc20-external-api-down` |  |

### BR-PRIV — Privacidade

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-PRIV-01` | Auditoria e comprovante nunca expõem nome, e-mail ou id interno | ✅ | `auctions/receipts.service.ts`<br>`audit/audit.service.ts`<br>`web:ReceiptCard.tsx` +1 | `auctions/settlement-receipts.spec.ts`<br>`audit/audit.spec.ts`<br>`seed/seed.spec.ts` | `uc18-audit-integrity`<br>`uc19-privacy`<br>`uc13-leading-outbid` +2 |  |
| `BR-PRIV-02` | Pseudônimo estável dentro do lote e diferente entre lotes | ✅ | `shared/pseudonym.ts`<br>`web:PseudonymLabel.tsx`<br>`web:ReceiptCard.tsx` +3 | `audit/audit.spec.ts`<br>`web:LotCard.test.tsx`<br>`web:AuditEventLabel.test.tsx` | `uc19-privacy`<br>`uc13-leading-outbid` |  |
| `BR-PRIV-03` | Na sala, o logado vê os próprios lances como "Você" | ✅ | `web:BidHistory.tsx` | `web:room.components.test.tsx` | `uc19-privacy`<br>`uc13-leading-outbid` |  |
| `BR-PRIV-04` | Leiloeiro aparece pelo nome de exibição | ✅ | `auctions/receipts.service.ts`<br>`auctions/lots-read.service.ts` | `auctions/settlement-receipts.spec.ts` | `uc19-privacy`<br>`uc17-receipt` |  |

### BR-EXT — API externa

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-EXT-01` | Itens só entram pela API pública escolhida (Scryfall) | ✅ | `catalog/scryfall.normalizer.ts` | `catalog/catalog.spec.ts` | `uc06-item-search` |  |
| `BR-EXT-02` | Vitrine, salas, lances, carteira, auditoria e comprovante usam só a cópia guardada | ✅ | `prisma/schema.prisma`<br>`auctions/lots.service.ts`<br>`catalog/catalog.service.ts` | `auctions/lots-create.spec.ts`<br>`catalog/catalog.spec.ts` | `uc06-item-search`<br>`uc07-create-lot`<br>`uc20-external-api-down` +1 |  |
| `BR-EXT-03` | Falha/limite da API afeta só a busca; painel avisa e oferece itens já consultados | ✅ | `prisma/schema.prisma`<br>`web:ReviewLotPage.tsx`<br>`web:useCatalogSearch.ts` +1 | `catalog/catalog.spec.ts`<br>`web:ReviewLotPage.test.tsx`<br>`web:ItemCard.test.tsx` +1 | `uc06-item-search`<br>`lots/kit.ts`<br>`uc07-create-lot` +1 |  |
| `BR-EXT-04` | Imagem com alternativa se o endereço externo falhar | ✅ | `web:LotCard.tsx`<br>`web:Stage.tsx` | `web:LotCard.test.tsx`<br>`web:room.components.test.tsx`<br>`web:ItemCard.test.tsx` | `uc06-item-search`<br>`uc20-external-api-down`<br>`uc17-receipt` |  |
| `BR-EXT-05` | Buscas repetidas reaproveitam resultado recente; busca após pausa de digitação | ✅ | `catalog/catalog.service.ts`<br>`web:useCatalogSearch.ts`<br>`web:useDebouncedValue.ts` | `catalog/catalog.spec.ts`<br>`web:ItemSearchPanel.test.tsx` | `uc06-item-search` |  |
| `BR-EXT-06` | Fonte e créditos exibidos no lote | ✅ | `web:SourceLink.tsx` | `web:ItemCard.test.tsx` | *uc06-item-search (crédito da fonte no resultado)*<br>*uc17-receipt (fonte no comprovante)* | Crédito e link da fonte na sala (`LotGallery`) e no comprovante; sem teste E2E dedicado. |

### BR-RBAC — Papéis e permissões

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-RBAC-01` | Toda ação protegida por permissão, não por nome de papel | ✅ | `auth/auth.guard.ts`<br>`shared/auth.decorators.ts` | *catalog / payments / lots-create / lots-cancel / lots-seller-panel / settlement-receipts .spec: "BR-RBAC: visitors get 401 and bidders 403"* | `uc03-role-access` | Desvios D3/D4 (architecture.md): `bidding.service` lê `user.role === 'auctioneer'` só para escolher o código de erro; a rota usa `@RequireLogin` e o serviço exige `bid.place`. Autorização continua por permissão. |
| `BR-RBAC-02` | Papel = conjunto de permissões; iniciais Visitante, Licitante, Leiloeiro | ✅ | `shared/permissions.ts` (DEFAULT_ROLES)<br>`auth/rbac.service.ts` | `auth/auth.spec.ts`<br>`test/smoke.spec.ts` ("BR-RBAC-02: seeds the initial roles") | — |  |
| `BR-RBAC-03` | Novas permissões e papéis podem ser criados depois, como dados | ✅ | `auth/rbac.service.ts`<br>`auth/auth.guard.ts` (lê permissões do banco a cada requisição)<br>`prisma/schema.prisma` | `auth/auth.spec.ts` (4 testes: papel + permissões só como linhas, concessão sem novo login, permissão nova, `publicSignup`) | — | Prova incorporada ao repositório (antes só em testes temporários do validador). |
| `BR-RBAC-04` | Cada papel indica se pode ser escolhido no cadastro público (`publicSignup`) | ✅ | `auth/auth.service.ts`<br>`contract:dto.ts` | *auth.spec.ts: "lists the roles open for public sign-up" e "unknown role" recusado* | `uc01-sign-up` |  |
| `BR-RBAC-05` | A separação do enunciado vem das permissões | ✅ | `shared/permissions.ts` (DEFAULT_ROLES) | `auth/auth.spec.ts` ("BR-USER-01 / BR-RBAC-02 / BR-RBAC-05") | — |  |
| `BR-RBAC-06` | Interface esconde menus por permissão e o servidor sempre confere de novo | ✅ | `auth/auth.guard.ts`<br>`web:router.tsx`<br>`web:RequirePermission.tsx` +1 | `web:Header.test.tsx` | `uc03-role-access` |  |
| `BR-RBAC-07` | Recusa por permissão: `FORBIDDEN` (mensagem diz qual ação) | ✅ | `auth/auth.guard.ts` | *catalog.spec.ts: 401/403 em toda rota do catálogo, com `data.permission`*<br>*payments.spec.ts: auctioneer 403* | `uc03-role-access` | `FORBIDDEN` com `data.permission` (verificado na enumeração e em catalog.spec/payments.spec). Mensagem na UI diz qual ação (i18n `errors.FORBIDDEN`). |
| `BR-RBAC-08` | Papéis e permissões criados por dados iniciais ou script; sem tela administrativa | ✅ | `auth/rbac.service.ts` (ausência deliberada de rota/tela administrativa)<br>`docs/engineering/rbac.md` (SQL e script) | `auth/auth.spec.ts` ("BR-RBAC-08 / BR-USER-04": enumera as rotas) | — | Requisito negativo provado por teste que enumera as rotas. |

### BR-PERF — Desempenho e isolamento

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-PERF-01` | Visitantes só leem; sua carga nunca atrasa nem derruba lances | ✅ | `realtime/lots.gateway.ts`<br>`web:roomQueries.ts` | `auctions/bidding-concurrency.spec.ts` ("BR-PERF-01 / BR-PERF-06": leituras públicas com o lock do lote ocupado)<br>`realtime/realtime.spec.ts` | `uc26-visitor-isolation` | Isolamento é lógico (mesmo processo/pool); teste de lock e E2E com 20 abas de visitantes; sem teste de carga real (lacuna Baixa). |
| `BR-PERF-02` | Falha/lentidão na leitura pública afeta só a visualização | ✅ | `web:roomQueries.ts` | *(somente E2E: uc26-visitor-isolation)* | `uc26-visitor-isolation` | Provado em E2E (leitura pública falhando; lances continuam). |
| `BR-PERF-03` | Logados: tempo real por socket (meta ≤ 2 s); visitantes: consulta a cada 5 s | ✅ | `realtime/lots.gateway.ts`<br>`contract:events.ts`<br>`contract:rules.ts` +6 | `realtime/realtime.spec.ts`<br>`web:RoomPage.test.tsx` | `uc21-realtime`<br>`uc11-visitor-room` |  |
| `BR-PERF-04` | Cartões da vitrine atualizam por consulta periódica para todos | ✅ | `contract:rules.ts`<br>`web:showcase.ts`<br>`web:HomePage.tsx` | `auctions/lots-showcase.spec.ts`<br>`web:HomePage.test.tsx`<br>`web:ShowcasePage.test.tsx` | `uc10-showcase` |  |
| `BR-PERF-05` | Auditoria e comprovante públicos não competem com a operação de lances | ✅ | `audit/audit.controller.ts`<br>`audit/audit.service.ts` (snapshot RepeatableRead somente leitura) | `auctions/bidding-concurrency.spec.ts` ("BR-PERF-01 / BR-PERF-06": auditoria lida com o lock do lote ocupado) | `uc26-visitor-isolation` | Também E2E: inundação de leituras de auditoria não atrasa lances. |
| `BR-PERF-06` | Arquitetura trata o isolamento de leitura e escrita desde o início | ✅ | `app.module.ts` (comentário de arquitetura)<br>`docs/engineering/architecture.md` §9 | `auctions/bidding-concurrency.spec.ts` ("BR-PERF-01 / BR-PERF-06") | — | Requisito arquitetural; evidência = estrutura + teste de lock + UC26. |

### BR-SEC — Segurança anti-bot

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-SEC-01` | Toda rota exige verificação Cloudflare Turnstile | ✅ | `security/turnstile.rules.ts`<br>`security/turnstile.guard.ts`<br>`security/security.module.ts` | `security/turnstile.spec.ts` | `uc27-turnstile` | Guard global cobre as 21 rotas HTTP protegidas + socket; isentas: GET /health, POST /turnstile/verify e /test/* só com TEST_MODE. Casca estática da SPA não passa pelo guard (por desenho). Enumeração: validation-report §3. |
| `BR-SEC-02` | Modo invisível: sem caixa nem desafio | ✅ | `security/turnstile.rules.ts`<br>`security/security.module.ts` | `security/turnstile.spec.ts` | `e2e:selectors.ts`<br>`00-smoke`<br>`uc27-turnstile` |  |
| `BR-SEC-03` | Validação sempre no servidor (siteverify) antes de atender a rota | ✅ | `security/security.service.ts`<br>`security/turnstile.rules.ts`<br>`security/security.module.ts` | `security/turnstile.spec.ts` | `uc27-turnstile` |  |
| `BR-SEC-04` | Token de uso único (5 min): toda escrita leva token novo | ✅ | `security/security.service.ts`<br>`security/turnstile.rules.ts`<br>`security/cloudflare-turnstile.client.ts` +5 | `security/turnstile.spec.ts` | `uc27-turnstile` | Reuso é detectado pelo Cloudflare; o secret de teste 1x…AA aceita o mesmo token, então "duplicado" só é provado em Jest com Cloudflare simulado (limite documentado no cabeçalho de uc27-turnstile.spec.ts). |
| `BR-SEC-05` | Leituras e socket usam o passe de leitura `ts_pass` (TTL 4 min) | ✅ | `realtime/lots.gateway.ts`<br>`security/security.service.ts`<br>`security/turnstile.rules.ts` +4 | `realtime/realtime.spec.ts`<br>`security/turnstile.spec.ts` | `e2e:api.ts`<br>`uc27-turnstile` |  |
| `BR-SEC-06` | Token/passe ausente, vencido, reutilizado ou reprovado → `TURNSTILE_FAILED` | ✅ | `security/security.service.ts`<br>`security/turnstile.rules.ts`<br>`security/security.module.ts` +1 | `security/turnstile.spec.ts` | `uc27-turnstile` |  |
| `BR-SEC-07` | Cloudflare indisponível: todas as rotas recusadas (falha fechada) | 🟡 | `security/security.service.ts`<br>`security/turnstile.rules.ts`<br>`security/security.module.ts` | `security/turnstile.spec.ts` | `uc27-turnstile` | Decisão documentada (D5, ADR-007, requirements.md): escritas e verificação falham fechadas (Jest). Leituras/socket de quem já tem passe válido continuam com o Cloudflare fora por, no máximo, o TTL do passe (4 min). A literal "todas as rotas recusadas" não é atendida; aceito para proteger a leitura pública. |
| `BR-SEC-08` | Chaves em variáveis de ambiente; chaves de teste em dev/E2E | ✅ | `security/turnstile.rules.ts`<br>`security/security.module.ts` | `security/turnstile.spec.ts` | `e2e:env.ts`<br>`uc27-turnstile` |  |
| `BR-SEC-09` | Mensagens de erro genéricas | ✅ | `security/security.service.ts`<br>`security/turnstile.rules.ts`<br>`security/security.module.ts` | `security/turnstile.spec.ts` | `uc02-login`<br>`uc27-turnstile` |  |

### BR-QA — Qualidade e testes

| ID | Regra (resumo) | Status | Implementação | Testes Jest / Vitest | Testes E2E | Notas e lacunas |
|---|---|---|---|---|---|---|
| `BR-QA-01` | Cada BR e cada critério de aceite tem ≥ 1 teste automatizado | ✅ | `apps/api/jest.config.js`<br>`apps/api/test/traceability.spec.ts` | `test/traceability.spec.ts` (as 99 regras de requirements.md têm citação em código e em teste) | — | Imposto automaticamente a cada execução do Jest: uma regra sem citação quebra o teste. |
| `BR-QA-02` | Unitários do front com Vitest | ✅ | `apps/web/vite.config.ts` | `test/traceability.spec.ts` ("BR-QA-02") | — | Web: 50 arquivos / 479 testes Vitest. |
| `BR-QA-03` | Unitários do back com Jest + SWC | ✅ | `apps/api/jest.config.js` (@swc/jest) | `test/traceability.spec.ts` ("BR-QA-03") | — | API: 24 suítes / 335 testes (334 passam, 1 pulado). |
| `BR-QA-04` | E2E com Playwright para todos os casos de uso | ✅ | `testing/testing.module.ts` | `test/traceability.spec.ts` ("BR-QA-04 / BR-QA-05") | — | 383 testes Playwright enumerados (UC01–UC27 + UC28 + a11y). |
| `BR-QA-05` | E2E roda contra a app real; só API externa e relógio controlados | ✅ | `testing/testing.module.ts` | `test/traceability.spec.ts` ("BR-QA-04 / BR-QA-05") | — | Só relógio (`/api/test/clock`) e catálogo (`/api/test/catalog`) são simulados. |
| `BR-QA-06` | Relógio controlável (ClockService + /api/test/clock) | ✅ | `testing/testing.service.ts`<br>`shared/clock.service.ts` | `testing/testing.spec.ts` | `e2e:clock.ts` |  |
| `BR-QA-07` | API externa substituível por respostas controladas | ✅ | `catalog/catalog.service.ts`<br>`catalog/catalog.types.ts`<br>`catalog/scryfall.client.ts` +1 | `catalog/catalog.spec.ts` | `e2e:catalog.ts` |  |
| `BR-QA-08` | Cada E2E parte de estado conhecido e é independente | ✅ | `testing/testing.service.ts` | `test/traceability.spec.ts` ("BR-QA-08": dois bancos isolados)<br>`testing/testing.spec.ts` | — | Exceção documentada: UC22 usa o seed global e toma o gate exclusivo (support/gate.ts). |
| `BR-QA-09` | Tempo real/concorrência/reconexão com vários contextos de navegador | ✅ | `auctions/bidding.service.ts` (comentário) | `auctions/bidding-concurrency.spec.ts` ("BR-QA-09") | `e2e:fixtures.ts` |  |
| `BR-QA-10` | Adulteração testada alterando o banco diretamente | ✅ | `audit/audit.service.ts` (cabeçalho) | `audit/audit.spec.ts`<br>`seed/seed.spec.ts` | `e2e:db.ts`<br>`uc18-audit-integrity` | 28 testes de adulteração direto no banco (tabela bids, cadeia, ambos). |
| `BR-QA-11` | Um comando roda tudo; falha de E2E gera screenshot e trace | ✅ | `apps/web/vite.config.ts` (comentário) | `test/traceability.spec.ts` ("BR-QA-11") | — | O teste verifica o `npm test` raiz (inclui `test:shared`) e `trace: retain-on-failure` / `screenshot: only-on-failure`; a execução ponta a ponta do comando raiz não foi repetida. |
| `BR-QA-12` | E2E usa as chaves de teste do Turnstile | 🟡 | `config.ts` (chave padrão = secret de teste)<br>`security/cloudflare-turnstile.client.ts` | `security/turnstile.spec.ts` (Cloudflare simulado: rejeitado, reutilizado, fora do ar) | `e2e:env.ts`<br>`uc27-turnstile` | E2E usa as chaves de teste (site 1x…BB, secret 1x…AA) e prova passa + ausência/vencimento/falsificação do passe. "Falha" (2x…) e "duplicado" (3x…) não são exercidos contra o Cloudflare: só em Jest com cliente simulado. |


### 1.1 Rastreio (regra dura 0.6: "cada regra é citada no código e em ao menos um teste")

- **Situação atual: as 99 regras são citadas em código de produção e em ao menos um teste.** A lacuna encontrada pelo validador (21 regras sem citação no código e 12 sem citação em teste) foi fechada com comentários `// BR-XXX-NN` nos pontos de aplicação e IDs nos títulos de teste (sem mudança de comportamento).
- **Imposto automaticamente:** `apps/api/test/traceability.spec.ts` lê as 99 regras de `docs/product/requirements.md`, varre `apps/`, `packages/` e `e2e/tests` (expandindo `BR-X-01/02` e `BR-X-01..05`) e falha se alguma regra não tiver citação em código **e** em teste. Também verifica a fiação das ferramentas (BR-QA-02/03/04/05/08/11).
- Requisitos puramente negativos/estruturais agora têm teste próprio: BR-USER-04 e BR-RBAC-08 (`auth.spec.ts` enumera as rotas do Express: nenhuma rota de recuperação de senha, administração ou papéis além de `GET /auth/roles`) e BR-PERF-06 (`bidding-concurrency.spec.ts`: leituras públicas de sala e auditoria respondem com o lock do lote ocupado).

## 2. Features F00–F13

| Feature | Domínio | Status | Evidência (código · testes) | Notas |
|---|---|---|---|---|
| F00 Contrato compartilhado | kernel | ✅ | `packages/shared/src` (dto, errors, events, locales, money, permissions, routes, rules) · usado por API e web; `parity.test.ts` valida `ERRORS` × locales; `packages/shared/test` (Vitest, 38 testes: lotState, computeExtension com teto, minAcceptableBid, money, papéis padrão, catálogo de erros) | |
| F01 Contas e acesso + RBAC | auth | ✅ | `auth/application/{auth,rbac}.service.ts`, `auth.guard.ts` · `auth.spec.ts` (4), `auth.pages.test`, `RequirePermission.test`, E2E uc01/uc02/uc03 (64) | Papéis como dados provado por testes do repositório (`auth.spec.ts`, 4 testes de RBAC por dados) |
| F02 Carteira | payments | ✅ | `payments/application/payments.service.ts` + `CHECK wallet_non_negative` · `payments.spec.ts` (30), `wallet-rules.spec.ts` (6), E2E uc04/uc05 (22) | Extrato do leiloeiro fora do escopo (BR-WALLET-07, decisão D6) |
| F03 Catálogo externo | catalog | ✅ | `catalog/{application,infrastructure}` · `catalog.spec.ts` (26), E2E uc06 (12), uc20 (3) | Contrato Scryfall ao vivo existe, pulado por padrão |
| F04 Lotes + painel | auctions | ✅ | `auctions/application/lots/*`, índice parcial `lots_one_active_per_item` · `lots-create/cancel/seller-panel.spec` (38), E2E uc07/08/09/23 (48) | |
| F05 Vitrine (+O1) | auctions | ✅ | `lots/showcase.service.ts`, web `ShowcasePage` · `lots-showcase.spec.ts` (15), E2E uc10 (22) + uc24 (19) | |
| F06 Motor de lances | auctions | ✅ | `bidding/bidding.service.ts`, `bid-rules.ts`, `computeExtension` · `bidding*.spec` (34), E2E uc12/13/14 (29) | Cenário de aceite completo coberto (bidding.spec "F06 acceptance scenario") |
| F07 Sala ao vivo | realtime + auctions | ✅ | `lots.gateway.ts`, `RealtimeService`, web `RoomPage` · `realtime.spec.ts` (19), `roomReducer.test`, E2E uc11/21/26 (13) | |
| F08 Encerramento e liquidação | auctions + payments | ✅ | `settlement.service.ts`, `settlement.ticker.ts` · `settlement*.spec` (26), E2E uc15 (4) | Idempotente e concorrente testado |
| F09 Meus arremates e comprovante | auctions | ✅ | `receipts.service.ts`, `my-bids.service.ts` · `settlement-receipts.spec.ts` (10), E2E uc16/uc17 (8) | |
| F10 Auditoria | audit | ✅ | `audit/{domain/chain.ts,application/audit.service.ts}` · `audit.spec.ts` (33), `chain.spec.ts` (16), E2E uc18 (28) + uc19 (3) | 7 formas de adulteração + ponto da quebra cobertos |
| F11 Entrega | testing + todos | 🟡 | seed ✅ (`seed.spec.ts`, 12), Dockerfile/compose/`.env.example` ✅, README ✅ com placeholders, declaração de IA ✅ com marca `AUTHOR`, UC22 ✅ | **Deploy público ❌**; screenshots do README ausentes; vídeos em produção |
| F12 Testes | testing | ✅ | Jest 335, Vitest 479 + 38 (shared), Playwright 383 · `/api/test/*` (clock, catalog, reset, run-closer) | Execução E2E não repetida pelo validador |
| F13 Turnstile invisível | security | ✅ | `security/*`, web `turnstile.ts`, `TurnstileProvider` · `turnstile.spec.ts` (34), E2E uc27 (30) | BR-SEC-07 🟡 (decisão D5), BR-QA-12 🟡 |

## 3. Casos de uso UC01–UC27

Resultado = cobertura dos cenários listados em [use-cases-and-tests](../product/use-cases-and-tests.md) (cada cenário tem teste nomeado). "E2E" = número de testes do arquivo. Execução do Playwright não repetida pelo validador.

| UC | Caso de uso | Status | Arquivo E2E (testes) | Jest | Vitest |
|---|---|---|---|---|---|
| UC01 | Cadastro | ✅ | `access/uc01-sign-up` (19) | auth.spec | auth.pages.test |
| UC02 | Login, logout, sessão | ✅ | `access/uc02-login` (20) | auth.spec | auth.pages.test, safeNext.test |
| UC03 | Acesso por papel | ✅ | `access/uc03-role-access` (25) | auth.spec, bidding.spec | RequirePermission.test, router.test, Header.test |
| UC04 | Depositar | ✅ | `wallet/uc04-deposit` (15) | payments.spec, wallet-rules.spec | DepositForm.test, depositValidation.test |
| UC05 | Carteira e extrato | ✅ | `wallet/uc05-wallet-statement` (7) | payments.spec, settlement.spec | WalletSummary.test, LedgerTable.test |
| UC06 | Buscar itens | ✅ | `catalog/uc06-item-search` (12) | catalog.spec | ItemSearchPanel.test, ItemCard.test |
| UC07 | Criar lote | ✅ | `lots/uc07-create-lot` (31) | lots-create.spec | NewLotPage.test, ReviewLotPage.test |
| UC08 | Cancelar lote | ✅ | `lots/uc08-cancel-lot` (9) | lots-cancel.spec | SellerPanelPage.test |
| UC09 | Meus lotes e total recebido | ✅ | `seller/uc09-panel-results` (4) | lots-seller-panel.spec | SellerPanelPage.test |
| UC10 | Vitrine | ✅ | `showcase/uc10-showcase` (22) | lots-showcase.spec | ShowcasePage.test |
| UC11 | Sala como visitante | ✅ | `room/uc11-visitor-room` (6) | — (não planejado) | RoomPage.test, BidForm.test |
| UC12 | Dar lance | ✅ | `bidding/uc12-place-bid` (17) | bidding.spec, bidding-concurrency.spec | BidForm.test |
| UC13 | Liderar e ser superado | ✅ | `bidding/uc13-leading-outbid` (7) | bidding.spec | room.components.test, roomReducer.test |
| UC14 | Prorrogação | ✅ | `bidding/uc14-extension` (5) | bidding-time.spec | roomReducer.test |
| UC15 | Encerramento e liquidação | ✅ | `settlement/uc15-closing` (4) | settlement.spec, settlement-ticker.spec | — |
| UC16 | Meus arremates | ✅ | `bidding/uc16-my-bids` (4) | settlement-receipts.spec | MyBidsPage.test |
| UC17 | Comprovante | ✅ | `settlement/uc17-receipt` (4) | settlement-receipts.spec | ReceiptPage.test |
| UC18 | Auditoria | ✅ | `audit/uc18-audit-integrity` (28) | audit.spec, chain.spec, seed.spec | AuditPage.test, AuditSeal.test |
| UC19 | Privacidade | ✅ | `audit/uc19-privacy` (3) | audit.spec, settlement-receipts.spec | room.components.test |
| UC20 | Resiliência à API externa | ✅ | `seller/uc20-external-api-down` (3) | catalog.spec, lots-create.spec | ItemSearchPanel.test |
| UC21 | Tempo real e reconexão | ✅ | `realtime/uc21-realtime` (4) | realtime.spec | roomReducer.test, serverClock.test |
| UC22 | Primeiro acesso do avaliador | ✅ | `evaluator/uc22-first-access` (1, serial) | seed.spec | — |
| UC23 | Tentar cancelar lote com lances | ✅ | `lots/uc23-cancel-with-bids` (4) | lots-cancel.spec | SellerPanelPage.test |
| UC24 | Busca e filtro (O1) | ✅ | `showcase/uc24-search-filter` (19) | lots-showcase.spec | ShowcasePage.test |
| UC25 | Tema claro/escuro (O5) | ✅ | `a11y/a11y` (3 de UC25 + axe) | — | theme.test |
| UC26 | Visitantes não afetam licitantes | 🟡 | `realtime/uc26-visitor-isolation` (3) | **ausente** (Jest planejado) | — |
| UC27 | Turnstile | 🟡 | `security/uc27-turnstile` (30) | turnstile.spec (34) | api.test, VerificationFailedPage.test |

Extras não numerados nos documentos de produto: **UC28 idioma** (`i18n/uc28-language`, 35 testes), **acessibilidade** (`a11y/a11y`, 37 testes além dos 3 de UC25) e **smoke** (2). Total E2E: 19+20+25+15+7+12+31+9+4+22+6+17+7+5+4+4+4+28+3+3+4+1+4+19+3+3+30 (UC) + 35 + 37 + 2 = **383**.

Notas: UC03 ✅ desde que o cenário "novo papel como dado" ganhou testes no repositório (`auth.spec.ts`); UC26 🟡 porque só existe E2E (carga de 20 abas, sem teste de carga real); UC27 🟡 porque "token reutilizado" e "Cloudflare indisponível" só são provados em Jest com Cloudflare simulado (as chaves de teste não permitem reproduzi-los no E2E). Os demais cenários de UC27 estão cobertos no E2E.

## 4. Itens obrigatórios do desafio

Fonte: [vision.md §6 "Do enunciado do desafio às features"](../product/vision.md) e [requirements.md §1/§3](../product/requirements.md).

| # | Item | Status | Evidência | Notas |
|---|---|---|---|---|
| 1 | Leiloeiro cria lotes a partir de itens de API pública (Scryfall) | ✅ | BR-LOT-01, BR-EXT-01 · UC06/UC07 | Cópia completa do item no lote |
| 2 | Início, fim, lance inicial e incremento mínimo | ✅ | BR-LOT-02/03 · UC07 (31 E2E) | |
| 3 | Licitante deposita saldo simulado | ✅ | BR-WALLET-02 · UC04 | Limite R$ 1.000.000,00 por depósito |
| 4 | Lances só enquanto ao vivo (fim exclusivo) | ✅ | BR-BID-01 · UC12/UC14 | Testado no milissegundo |
| 5 | Primeiro lance ≥ inicial; seguintes ≥ atual + incremento | ✅ | BR-BID-02/03 | |
| 6 | Líder não cobre o próprio lance | ✅ | BR-BID-04 | |
| 7 | Disponível = total − comprometido | ✅ | BR-WALLET-01 | `CHECK wallet_non_negative` no banco |
| 8 | Anti-sniping (prorrogação com teto) | ✅ | BR-TIME-01/02 · UC14 | Janela 2 min, +2 min, teto 10 min |
| 9 | Liquidação: debita vencedor, credita leiloeiro | ✅ | BR-SETTLE-01..05 · UC15 | Única e concorrente-segura |
| 10 | Comprovante compartilhável | ✅ | BR-SETTLE-06 · UC17 | Código de 12 símbolos (CSPRNG) |
| 11 | Auditoria pública sem login | ✅ | BR-AUD-01 · UC18 | |
| 12 | Histórico à prova de adulteração, técnica explicada | ✅ | BR-AUD-02..06 · README "Tamper-evident audit" | HMAC-SHA256 por lote + âncoras `chainHead`/`bidCount`; 7 formas de adulteração detectadas |
| 13 | Privacidade (sem dados pessoais) | ✅ | BR-PRIV-01..04 · UC19 | |
| 14 | API externa fora do ar não quebra vitrine, sala, auditoria, comprovante | ✅ | BR-EXT-02/03 · UC20 | |
| 15 | Vitrine (ao vivo, agendados, encerrados) | ✅ | BR-LOT-05/06 · UC10 | |
| 16 | Sala em tempo real sem recarregar | ✅ | BR-PERF-03 · UC21 | ≤ 2 s medido no E2E |
| 17 | Carteira do licitante e "meus arremates" | ✅ | UC05, UC16 | |
| 18 | Mensagens de recusa claras (1 motivo) | ✅ | BR-BID-06/07 · catálogo de 25 códigos, todos traduzidos | |
| 19 | Dados de demonstração (seed) e comando de reset | ✅ | `apps/api/src/seed/scenario.ts`, `npm run db:seed`, `POST /api/test/reset`, `SEED_ON_BOOT` · `seed.spec.ts` (12) | 3 usuários, 18 lotes, cadeia de auditoria íntegra |
| 20 | README completo (config, usuários, API/limites, técnica e adulteração, decisões, limitações, testes, chaves Turnstile, roteiro) | 🟡 | `README.md` / `README.pt-BR.md` (278 linhas cada, paridade estrutural) | Conteúdo exato (ver validation-report §5), mas com 6 imagens quebradas e URL de deploy `TODO` |
| 21 | Declaração de uso de IA | 🟡 | README "AI usage declaration" | Resta o comentário `<!-- AUTHOR: confirm … -->` para o autor confirmar o que revisou |
| 22 | Deploy público | ❌ | `Dockerfile`, `docker-compose.yml`, `.env.example`, `docs/engineering/deploy.md` | **Sem URL pública**: README mostra `https://TODO-your-deploy-url`. Artefatos prontos; build da imagem não verificado (daemon Docker parado) |
| 23 | Testes automatizados (Jest+SWC, Vitest, Playwright) | ✅ | 335 + 479 + 38 + 383 testes | E2E não reexecutado pelo validador |

## 5. Itens opcionais

| Item | Status | Evidência | Notas |
|---|---|---|---|
| O1 Busca e filtros na vitrine | ✅ | `showcase.service.ts` (q, minCents, maxCents, endsWithinMin), web `FilterBar` · `lots-showcase.spec.ts` (6 de filtros), E2E `uc24-search-filter` (19) | URL compartilhável, debounce |
| O2 Cancelar lote com lances e estornar | ➖ | Descartado por decisão (BR-LOT-08) | |
| O3 Docker Compose | 🟡 | `docker-compose.yml` (`docker compose config` válido), `Dockerfile` multi-stage, `.dockerignore` | Build/subida não verificados: o daemon do Docker estava parado na validação |
| O4 Testes automatizados | ✅ | virou F12 | |
| O5 Modo escuro | ✅ | `tokens.css` `[data-theme='dark']`, `ThemeToggle`, `theme.ts` · `theme.test` (11), E2E UC25 (3) + axe em claro/escuro | Segue a preferência do sistema, sem flash |

## 6. Pedidos extras do usuário, com verificações objetivas

| # | Pedido | Status | Resumo da verificação |
|---|---|---|---|
| E1 | Domínios prontos para virar serviços (auth, payments, auctions…) | 🟡 | 8 domínios + kernel, cada um com módulo, tabelas e testes próprios; serviços públicos e extração documentados (architecture §5, §8, ADR-001). **Mas** há ciclos entre domínios e arestas fora da tabela do CLAUDE.md (§6.1) |
| E2 | Mesma arquitetura de pastas no back e no front | ✅ | 6 domínios espelhados + `realtime`/`testing` só no back (§6.2) |
| E3 | Todo o código e as respostas da API em inglês | ✅ | §6.3 |
| E4 | Front i18n pt-BR e en para todo item | ✅ | §6.4 |
| E5 | Componentes reutilizáveis | ✅ | §6.5 |
| E6 | Documentação .md para o Notion (histórias, requisitos, fluxos…) | ✅ | §6.6 |
| E7 | CLAUDE.md documentando tudo | ✅ | §6.7 (3 imprecisões encontradas, já corrigidas) |
| E8 | Turnstile invisível em TODAS as rotas | ✅ | §6.8 |
| E9 | Permissões por papel extensíveis | ✅ | §6.9 |
| E10 | Design inspirado no Dribbble | 🟡 | §6.10 |
| E11 | Testes unitários (Vitest, Jest+SWC) | ✅ | 479 + 38 + 335 testes passam (1 pulado deliberado) |
| E12 | Playwright cobrindo todos os casos de uso | 🟡 | 383 testes, UC01–UC27 + UC28 + a11y; **execução não verificada** |
| E13 | Arquivos de deploy | 🟡 | Dockerfile, compose, `.env.example`, `deploy.md` (Render, Fly.io, Railway, VPS, rollback); build não verificado; sem deploy público |
| E14 | Dados de seed | ✅ | `seed.spec.ts` 12 testes: 3 usuários, 18 lotes, auditoria íntegra, carteiras coerentes |
| E15 | README (en e pt-BR) | 🟡 | Exato, mas com placeholders (§validation-report 5) |
| E16 | Vídeos de demonstração | ⏳ | Em produção por outros agentes; ver §7 |

### 6.1 E1 — Fronteiras de domínio

Arestas de dependência entre domínios (serviço → serviço, extraídas dos `import` de `apps/api/src/domains`):

| De → Para | Via | Na tabela do CLAUDE.md §1? |
|---|---|---|
| auctions → payments, audit, catalog, realtime | `PaymentsService`, `AuditService`, `CatalogService`, `RealtimeService` | sim |
| auctions → auth | `AuthService.userFromId` (`bidding.service.ts`) | sim (adicionada) |
| payments → realtime | `RealtimeService` | sim |
| realtime → auth, auctions | `AuthService`, `LotsReadService` | sim |
| realtime → security | `SecurityService` (passe no handshake) | sim (adicionada) |
| audit → auctions | `LotsReadService` (modelo de leitura) | sim (adicionada) — desvio D1 |
| testing → auth, catalog, (auctions por busca dinâmica) | `RbacService`, `CatalogService` | sim ("tudo") |

- **Ciclos**: auctions ↔ audit e auctions ↔ realtime (documentados como D1; quebrados em código por módulo `@Global` e provider de leitura isolado). O CLAUDE.md §1 agora registra esses dois ciclos conhecidos com a justificativa.
- **Acesso direto a tabelas de outro domínio** (regra: "nunca por repositórios/modelos Prisma de outro domínio, exceto leitura no modelo de leitura"): `catalog` lê `lots` (D2, documentado); **`audit` lê `lots`, `bids` e `receipts` e ESCREVE `lots.chainHead`** (`audit.service.ts:47,74,76`) — agora listado como desvio D7 em architecture.md (N1). Os demais domínios só tocam as próprias tabelas (varredura de `prisma.<modelo>` por domínio).
- **Imports que contornam o serviço exportado**: nenhum no back (só `application/*.service.ts` e `*.module.ts` de outros domínios). No front: 3 imports profundos, todos em arquivos de teste/kit (`catalog/pages/ItemSearchPage.test.tsx` → `auctions/api/lotCreateDraft`; `auctions/api/lotCreateValidation.test.ts` e `lotCreateTestKit.ts` → `catalog/testItems`), e um ciclo `catalog ↔ auctions` via `index.ts` (documentado em web-architecture §10).
- Dependência de `shared/` do front em domínios: `shared/layout/*` e `shared/lib/socket.ts` importam `@/domains/auth` e `@/domains/payments` (via `index.ts`).

### 6.2 E2 — Back × front por domínio

| Domínio | API: nº de arquivos em domain / application / infrastructure / presentation / __tests__ | Web: api / components / pages / i18n / index.ts |
|---|---|---|
| auth | 0 / 2 / 0 / 2 / 1 | 5 / 6 / 3 / en+pt-BR / sim |
| payments | 1 / 1 / 0 / 1 / 2 | 7 / 11 / 2 / en+pt-BR / sim |
| catalog | 1 / 1 / 2 / 2 / 2 | 3 / 7 / 2 / en+pt-BR / sim |
| audit | 1 / 1 / 0 / 1 / 2 | 2 / 12 / 2 / en+pt-BR / sim |
| auctions | 0 / 13 / 0 / 3 / 13 | 19 / 49 / 16 / en+pt-BR / sim |
| security | 1 / 1 / 1 / 2 / 1 | 1 / 0 / 2 / en+pt-BR / sim |
| realtime | 1 / 1 / 0 / 1 / 1 | (sem pasta: `shared/lib/socket.ts`, `app/RealtimeBridge.tsx`) |
| testing | 1 / 1 / 0 / 2 / 1 | n/a (endpoints de teste) |

As camadas internas diferem de propósito (back: domain/application/infrastructure/presentation; front: api/components/pages/i18n), como o CLAUDE.md §2 prescreve. Observações: `domain/` de `auctions` e de `auth` foi removida (estava vazia; o CLAUDE.md diz que `domain/` só é criada quando há regras puras), e `infrastructure/` continua vazia nesses dois (só `.gitkeep`; em `auctions` as regras puras estão em `bid-rules.ts` e `packages/shared/src/rules.ts`); `web/domains/catalog/testItems.ts` é um arquivo solto fora das camadas.

### 6.3 E3 — Inglês no código e nas respostas da API

Comandos (a partir da raiz):

```
grep -rnP "[àáâãäçéêíóôõúüÀÁÂÃÇÉÊÍÓÔÕÚ]" apps packages e2e --include=*.ts --include=*.tsx --include=*.css --include=*.html --include=*.prisma --include=*.sql
grep -rniE "\\b(lance|leil[aã]o|leiloeiro|licitante|carteira|saldo|comprovante|vitrine|lote|ganhando|superado|…)\\b" apps/api/src apps/api/prisma packages/shared/src apps/web/src …
```

Resultado:
- **Código-fonte (fora de testes e dos JSON de locale): 0 palavras em português.** Únicos acentos: a **marca** "Casa Áurea" em `apps/web/index.html` (título) e um comentário de `design.css`. Duas ocorrências em comentário que citam o rótulo pt-BR do pseudônimo ("Licitante 7F3A").
- **Testes**: 123 linhas em 38 arquivos (testes Vitest e Playwright) afirmam textos em pt-BR **de propósito** (validam a tradução). É uma exceção razoável à regra 0.1 ("nenhum português em apps/"), mas a regra não a prevê.
- **API**: as 25 mensagens de `ERRORS` são inglês; os códigos de erro, enums, colunas do Prisma e logs também. Resposta de rotas desconhecidas e JSON malformado: `LOT_NOT_FOUND`/`VALIDATION_FAILED` em inglês.
- **Identificadores com palavra portuguesa**: o escopo npm `@leiloes/*`, os nomes de banco `leiloes*` e a variável `leiloes.newLotDraft` (251 linhas) usam "leiloes" (marca do projeto); `design/` (protótipos, fora de apps/packages) tem nomes de arquivo em português.

### 6.4 E4 — i18n

- Teste de paridade (`parity.test.ts`, 32 testes): mesmas chaves e mesmas variáveis de interpolação em todos os namespaces, sem valores vazios, e `errors.<CODE>` para os 25 códigos de `@leiloes/shared`. **Passa.**
- Contagem independente de chaves `en` = `pt-BR`: common 164, auctions 299, audit 56, auth 23, catalog 37, payments 35, security 4 (**618 em cada idioma**, 0 chaves faltando em qualquer direção).
- Varredura estática: 482 chamadas `t('literal')` em código de produção, 480 resolvem para uma chave existente (as 2 restantes são exemplo em comentário de `pageTitle.ts`); 0 textos literais em JSX; 0 `placeholder/aria-label/title/alt` literais. Chaves dinâmicas (`t(`room.sources.${x}`)`) não são verificáveis estaticamente; o E2E "no raw i18n keys leak" (en e pt-BR) cobre as páginas públicas.
- Padrão de idioma: navegador → fallback `en`, persistência em `localStorage('locale')` (E2E UC28, 35 testes).

### 6.5 E5 — Componentes reutilizáveis

Kit `apps/web/src/shared/ui`: 20 componentes (Button/ButtonLink, Chip, Banner, Stage, Money, Countdown, FormField, Input/Select/Textarea/MoneyInput, Modal/ConfirmDialog, Toast, EmptyState, Tabs, Pagination, DataTable, Skeleton, StatCard, KeyValueList, SectionHeader, StatusSeal, Spinner).

| Componente | Arquivos que o usam | Domínios |
|---|---|---|
| Button / ButtonLink | 23 | todos os 6 |
| Banner | 21 | todos os 6 |
| Money | 16 | auctions, audit, payments |
| Skeleton | 11 | auctions, audit, auth, catalog, payments |
| EmptyState, Stage | 10, 10 | auctions, audit, catalog |
| Chip | 7 | auctions, audit, payments |
| Pagination | 5 | auctions, catalog, payments |
| Countdown, DataTable, FormField, KeyValueList, Spinner | 4 cada | 1–3 domínios |
| Tabs, StatCard, StatusSeal, ConfirmDialog | 3, 2, 1, 1 | |
| `MoneyInput`/`Input` | 4/6 | payments, auctions, catalog, auth |
| `SectionHeader` | **0** nos domínios | mantido de propósito: exportado pelo kit, documentado em `docs/engineering/ui-kit.md` e testado em `ui.display.test.tsx` |

Marcação própria fora do kit: 1 `<button>` cru (`DepositForm.tsx`, chips de valor rápido), nenhum `<table>`, nenhum `<input>/<select>/<textarea>` cru nos domínios. Domínios compõem o kit (ex.: `LotCard`, `BidForm`, `AuditEntryTable` sobre `DataTable`).

### 6.6 E6 — Documentação para o Notion

`docs/product`: vision, requirements, requirements-index (99 regras, 25 códigos de erro, 18 NFRs), user-stories (140 histórias Dado/Quando/Então), flows (16 diagramas Mermaid), use-cases-and-tests (27 UCs), glossary, README com guia de importação. Tudo Markdown simples com tabelas e Mermaid. `docs/engineering`: 17 documentos + 12 ADRs, em inglês. Verificação de links: 226 links relativos e 177 referências a caminhos de arquivos conferidos; **13 quebrados** (12 imagens de screenshot dos READMEs e 1 exemplo `arquivo.md` em prosa); 0 âncoras quebradas.

### 6.7 E7 — CLAUDE.md

Cobre regras duras, domínios, arquitetura de pastas, convenções de back e front, testes e mapa de docs. Imprecisões encontradas e **corrigidas**: (i) citava `auctions:viewerStatus.LEADING` (agora `common:viewerStatus.LEADING`); (ii) a tabela de dependências não incluía `audit → auctions`, `auctions → auth`, `realtime → security` (agora incluídas, com nota sobre os dois ciclos conhecidos e a justificativa); (iii) "Never check role names" era violado em um ponto (D3): `BiddingService` agora escolhe o código de erro por permissão (`lot.create` sem `bid.place`). A regra 0.1 ganhou a exceção para testes que afirmam texto pt-BR e para nomes de marca/pacote.

### 6.8 E8 — Turnstile em todas as rotas

Prova por enumeração (teste temporário do validador, fora do repositório): com `TURNSTILE_ENFORCE=1`, uma requisição anônima sem token/passe a cada uma das **27 rotas HTTP** registradas no Express devolveu `403 TURNSTILE_FAILED` em **21**; as **6 isentas** são exatamente as declaradas: `GET /api/health`, `POST /api/turnstile/verify` e as 4 rotas `/api/test/*` (que só existem com `TEST_MODE=1`; sem ele respondem 404 e deixam de ser isentas). O socket exige sessão **e** passe no handshake (`realtime.spec.ts`, E2E UC27). O `TurnstileGuard` roda antes do `AuthGuard` (teste "global guard order"). No front, `TurnstileProvider` envolve o app inteiro e obtém/renova o passe; toda escrita pede token novo; widget `execution: 'execute'`, `appearance: 'interaction-only'`, contêiner fora da tela; E2E prova a ausência de widget/iframe visível em 5 páginas + sala + auditoria. O segredo não aparece no bundle (`grep` no build) — só a site key. Ressalvas: a casca estática (HTML/JS) é servida sem verificação (necessário para carregar o widget); chaves de teste não permitem provar "duplicado" no E2E.

### 6.9 E9 — RBAC extensível

Leitura do código: papéis/permissões são linhas (`Role`, `Permission`, `RolePermission`); `AuthGuard` lê as permissões do banco **a cada requisição**; `ensureBaseData()` só faz upsert (nunca apaga papéis criados). Prova executada (teste temporário em `/tmp`, banco isolado, 3 testes, **passam**): (1) criar o papel `moderator` com `wallet.view` + `lot.view_own` **só com linhas** → `/auth/me` lista exatamente essas permissões, `GET /wallet` e `GET /lots/mine` = 200, `POST /wallet/deposit` = 403 `FORBIDDEN` com `data.permission = wallet.deposit`, `GET /catalog/search` = 403; `publicSignup=false` não aparece em `/auth/roles` e o cadastro é recusado, depois de virar `true` por UPDATE aparece e o cadastro funciona (201); (2) conceder `wallet.view` ao papel `auctioneer` por INSERT muda o comportamento na requisição seguinte, sem novo login e sem alterar código (403 → 200); (3) uma permissão nova (`report.view`) inserida como dado e ligada a um papel aparece nas permissões do usuário. Esses testes agora estão no repositório (`auth.spec.ts`, 4 testes, incluindo o ramo `publicSignup=false`); `testing.spec.ts` também fecha um lote de verdade por `/api/test/run-closer`.

### 6.10 E10 — Design inspirado no Dribbble

Não há referência explícita a Dribbble no repositório; existem 25 protótipos de tela em `design/screens` + guia `design/index.html` + `design/styles.css`, portados para tokens e CSS do web (`shared/styles`). As 15 páginas do web correspondem às telas do guia (home, leilões, sala em 8 estados, auditoria, carteira, comprovante, arremates, painel, novo lote/revisão, busca, cadastro/login, Turnstile, estados), com tema claro/escuro e 32 verificações axe (claro/escuro, en/pt-BR, cabeçalho compacto; sem violações sérias/críticas). Fidelidade visual não é verificável por máquina; faltam screenshots publicados para o avaliador.

## 7. Vídeos de demonstração (⏳ em andamento)

Estado ao fim da validação: `docs/delivery/videos/{flows,webm,raw}` com `01-auth` a `05-bidding` (mp4 + webm). **Sem índice** (`docs/delivery/videos/README.md`), que o CLAUDE.md §6 e o README esperam. O estado final está no [validation-report §6](validation-report.md#6-vídeos-de-demonstração).

## 8. Portões de qualidade (progress-tracker §6)

| Portão | Status | Evidência |
|---|---|---|
| 99 regras com ≥ 1 teste e citadas no código | ✅ | Todas citadas em código e em teste; imposto por `traceability.spec.ts` (§1.1) |
| 27 UCs com E2E (sucesso + recusas) | 🟡 | Cobertura completa (§3); execução não repetida |
| Cenário de aceite do motor (100/10) inteiro | ✅ | `bidding.spec.ts` "F06 acceptance scenario, step by step"; `bidding-concurrency.spec.ts`; `bidding-time.spec.ts` |
| 7 adulterações detectadas com ponto da quebra | ✅ | `audit.spec.ts` (33), `chain.spec.ts`, E2E UC18 (28) |
| Paridade `en`/`pt-BR` | ✅ | `parity.test.ts` 32 testes + contagem independente |
| Um comando roda Vitest, Jest e Playwright; falha gera screenshot e trace | ✅ | `npm test` raiz = api && web && e2e; `trace: retain-on-failure`, `screenshot: only-on-failure`, relatório HTML (config verificada, comando completo não executado) |
| API externa fora: vitrine, sala, carteira, auditoria, comprovante funcionam | ✅ | E2E UC20; Jest catalog/lots/settlement |
| Logados ≤ 2 s e visitantes sem impacto | ✅ | E2E UC21 e UC26 (medidos no E2E; não reexecutados) |
