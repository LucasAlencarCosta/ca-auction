# Casos de uso e plano de testes

> Mapeia **UC01–UC27** para features, domínios, regras `BR-*`, histórias e níveis de teste planejados. As colunas **Resultado**, **Evidência** e **Validado em** foram preenchidas pelo validador independente em 2026-10-23 (veja [requirements-traceability](../delivery/requirements-traceability.md), [validation-report](../delivery/validation-report.md) e [progress-tracker](../delivery/progress-tracker.md)). **Resultado** = cobertura verificada: cada cenário listado tem teste nomeado no nível indicado; Jest e Vitest foram executados (todos passam); os testes Playwright foram enumerados (`playwright test --list`: 383 em 29 arquivos) e tipados, mas **não reexecutados** pelo validador. ✅ = todos os cenários cobertos; 🟡 = lacuna descrita. Os números entre parênteses são a quantidade de testes E2E do arquivo. Descrição normativa dos casos de uso: [requirements.md](requirements.md) §5.

## Níveis de teste

| Nível | Ferramenta | Escopo | Comando |
|---|---|---|---|
| Jest | Jest + `@swc/jest` (back) | Regras de domínio, serviços, API com banco isolado por suíte | `npm test -w @leiloes/api` |
| Vitest | Vitest + Testing Library (front) | Componentes, hooks, formatação, paridade i18n | `npm test -w @leiloes/web` |
| Playwright | Playwright | Fluxos ponta a ponta contra API, web e Postgres reais, relógio e catálogo controláveis | `npm test -w @leiloes/e2e` |
| Vídeo | Playwright (modo demo) | Demonstração gravada dos fluxos principais | `npm run demo -w @leiloes/e2e` (saída em `docs/delivery/videos/`) |

Regra geral (`BR-QA-04`): cada caso de uso é coberto por E2E com o cenário de sucesso e **cada recusa** listada em "Cenários".

## 1. Mapa UC → features, regras, histórias e testes

| UC | Caso de uso | Features | Domínio | Regras | Histórias | Níveis planejados | Resultado | Evidência | Validado em |
|---|---|---|---|---|---|---|---|---|---|
| **UC01** | Cadastro | F01 | auth | `BR-USER-01`, `BR-USER-02`, `BR-RBAC-04` | `US-AUTH-01`, `US-AUTH-02`, `US-AUTH-03`, `US-QA-03` | Jest, Vitest, Playwright | ✅ | Jest: auth.spec; Vitest: auth.pages.test; E2E `access/uc01-sign-up` (19) | 2026-10-23 |
| **UC02** | Login, logout e sessão | F01 | auth | `BR-USER-03`, `BR-USER-04`, `BR-SEC-09` | `US-AUTH-04`, `US-AUTH-05`, `US-AUTH-06`, `US-AUTH-07`, `US-AUTH-12`, `US-SEC-09` | Jest, Playwright | ✅ | Jest: auth.spec; Vitest: auth.pages.test, safeNext.test; E2E `access/uc02-login` (20) | 2026-10-23 |
| **UC03** | Acesso por papel | F01 | auth | `BR-USER-01`, `BR-USER-03`, `BR-RBAC-01`, `BR-RBAC-02`, `BR-RBAC-03`, `BR-RBAC-05`, `BR-RBAC-06`, `BR-RBAC-07`, `BR-RBAC-08` | `US-AUTH-03`, `US-AUTH-08`, `US-AUTH-09`, `US-AUTH-10`, `US-AUTH-11`, `US-BID-05` | Jest, Vitest, Playwright | ✅ | Jest: auth.spec (inclui "novo papel como dado", `publicSignup=false` e ausência de rotas administrativas), bidding.spec; Vitest: RequirePermission.test, router.test, Header.test; E2E `access/uc03-role-access` (25) | 2026-10-23 |
| **UC04** | Depositar | F02 | payments | `BR-WALLET-02`, `BR-WALLET-07` | `US-WAL-02`, `US-WAL-03`, `US-WAL-09` | Jest, Playwright | ✅ | Jest: payments.spec, wallet-rules.spec; Vitest: DepositForm.test, depositValidation.test, WalletPage.test; E2E `wallet/uc04-deposit` (15) | 2026-10-23 |
| **UC05** | Carteira e extrato | F02 | payments | `BR-WALLET-01`, `BR-WALLET-03`, `BR-WALLET-04`, `BR-WALLET-07`, `BR-SETTLE-01` | `US-WAL-01`, `US-WAL-02`, `US-WAL-04`, `US-WAL-05`, `US-WAL-08`, `US-RT-05` | Jest, Playwright | ✅ | Jest: payments.spec, settlement.spec; Vitest: WalletSummary.test, LedgerTable.test; E2E `wallet/uc05-wallet-statement` (7) | 2026-10-23 |
| **UC06** | Buscar itens | F03 | catalog | `BR-EXT-01`, `BR-EXT-03`, `BR-EXT-04`, `BR-EXT-05`, `BR-LOT-10` | `US-CAT-01`, `US-CAT-02`, `US-CAT-03`, `US-CAT-04`, `US-CAT-05`, `US-CAT-06`, `US-QA-05` | Jest, Vitest, Playwright | ✅ | Jest: catalog.spec; Vitest: ItemSearchPanel.test, ItemCard.test, ItemSearchPage.test; E2E `catalog/uc06-item-search` (12) | 2026-10-23 |
| **UC07** | Criar lote | F04 | auctions, catalog | `BR-LOT-01`, `BR-LOT-02`, `BR-LOT-03`, `BR-LOT-04`, `BR-LOT-09`, `BR-LOT-10`, `BR-EXT-02`, `BR-EXT-03` | `US-CAT-06`, `US-CAT-09`, `US-CAT-10`, `US-LOT-01`, `US-LOT-02`, `US-LOT-03`, `US-LOT-04`, `US-LOT-05`, `US-LOT-06`, `US-I18N-04` | Jest, Vitest, Playwright, Vídeo | ✅ | Jest: lots-create.spec; Vitest: NewLotPage.test, ReviewLotPage.test, lotCreateValidation.test; E2E `lots/uc07-create-lot` (31) | 2026-10-23 |
| **UC08** | Cancelar lote | F04 | auctions | `BR-LOT-06`, `BR-LOT-07`, `BR-LOT-08`, `BR-LOT-11` | `US-LOT-08`, `US-LOT-09`, `US-LOT-10`, `US-LOT-11`, `US-LOT-12` | Jest, Playwright | ✅ | Jest: lots-cancel.spec; Vitest: SellerPanelPage.test; E2E `lots/uc08-cancel-lot` (9) | 2026-10-23 |
| **UC09** | Meus lotes, resultados e total recebido | F04, F08 | auctions, payments | `BR-SETTLE-07`, `BR-WALLET-08`, `BR-SETTLE-05` | `US-LOT-13`, `US-SET-12` | Jest, Playwright | ✅ | Jest: lots-seller-panel.spec, settlement.spec; Vitest: SellerPanelPage.test; E2E `seller/uc09-panel-results` (4) | 2026-10-23 |
| **UC10** | Vitrine | F05 | auctions | `BR-LOT-05`, `BR-LOT-06`, `BR-PERF-04`, `BR-TIME-05` | `US-LOT-07`, `US-LOT-12`, `US-LOT-14`, `US-LOT-15`, `US-LOT-16`, `US-LOT-17`, `US-RT-10` | Jest, Vitest, Playwright, Vídeo | ✅ | Jest: lots-showcase.spec; Vitest: ShowcasePage.test, LotCard.test, showcaseParams.test, HomePage.test; E2E `showcase/uc10-showcase` (22) | 2026-10-23 |
| **UC11** | Sala como visitante | F07 | auctions, realtime | `BR-BID-05`, `BR-PERF-01`, `BR-PERF-03`, `BR-USER-03` | `US-AUTH-12`, `US-BID-05`, `US-RT-01`, `US-RT-03` | Playwright | ✅ | Jest: (não planejado); Vitest: RoomPage.test, BidForm.test; E2E `room/uc11-visitor-room` (6) + `realtime/uc21-realtime` | 2026-10-23 |
| **UC12** | Dar lance | F06 | auctions, payments | `BR-BID-01`, `BR-BID-02`, `BR-BID-03`, `BR-BID-04`, `BR-BID-05`, `BR-BID-06`, `BR-BID-07`, `BR-BID-08`, `BR-BID-09`, `BR-BID-10`, `BR-WALLET-05`, `BR-WALLET-06` | `US-WAL-06`, `US-WAL-07`, `US-BID-01`, `US-BID-02`, `US-BID-03`, `US-BID-04`, `US-BID-05`, `US-BID-06`, `US-BID-07`, `US-BID-08`, `US-BID-09`, `US-BID-10`, `US-BID-11`, `US-BID-12`, `US-BID-13`, `US-BID-19`, `US-I18N-03`, `US-QA-07`, `US-QA-16` | Jest, Playwright, Vídeo | ✅ | Jest: bidding.spec, bidding-concurrency.spec; Vitest: BidForm.test, RoomPage.test; E2E `bidding/uc12-place-bid` (17) | 2026-10-23 |
| **UC13** | Liderar e ser superado | F06, F07 | auctions, payments, realtime | `BR-BID-11`, `BR-WALLET-03`, `BR-WALLET-04`, `BR-WALLET-06`, `BR-PRIV-03` | `US-WAL-04`, `US-WAL-05`, `US-WAL-07`, `US-BID-03`, `US-BID-04`, `US-BID-11`, `US-BID-14`, `US-RT-02`, `US-RT-04`, `US-RT-05`, `US-AUD-15` | Jest, Playwright, Vídeo | ✅ | Jest: bidding.spec, bidding-concurrency.spec; Vitest: room.components.test, roomReducer.test; E2E `bidding/uc13-leading-outbid` (7) | 2026-10-23 |
| **UC14** | Prorrogação | F06 | auctions | `BR-TIME-01`, `BR-TIME-02`, `BR-TIME-03`, `BR-TIME-04`, `BR-BID-01`, `BR-AUD-07` | `US-BID-07`, `US-BID-15`, `US-BID-16`, `US-BID-17`, `US-BID-18`, `US-SET-05`, `US-AUD-08`, `US-QA-04`, `US-QA-16` | Jest, Playwright, Vídeo | ✅ | Jest: bidding-time.spec, settlement.spec; Vitest: roomReducer.test, room.components.test; E2E `bidding/uc14-extension` (5) | 2026-10-23 |
| **UC15** | Encerramento e liquidação | F08 | auctions, payments | `BR-SETTLE-01`, `BR-SETTLE-02`, `BR-SETTLE-03`, `BR-SETTLE-04`, `BR-SETTLE-05`, `BR-TIME-05`, `BR-LOT-05` | `US-LOT-07`, `US-RT-10`, `US-SET-01`, `US-SET-02`, `US-SET-03`, `US-SET-04`, `US-SET-05`, `US-SET-06`, `US-SET-11`, `US-QA-04` | Jest, Playwright, Vídeo | ✅ | Jest: settlement.spec, settlement-ticker.spec; Vitest: —; E2E `settlement/uc15-closing` (4) | 2026-10-23 |
| **UC16** | Meus arremates | F09 | auctions | `BR-BID-11`, `BR-SETTLE-06` | `US-SET-10`, `US-SET-11` | Jest, Playwright | ✅ | Jest: settlement-receipts.spec; Vitest: MyBidsPage.test; E2E `bidding/uc16-my-bids` (4) | 2026-10-23 |
| **UC17** | Comprovante | F09 | auctions, audit | `BR-SETTLE-06`, `BR-PRIV-01`, `BR-PRIV-04`, `BR-AUD-04`, `BR-EXT-02`, `BR-EXT-04` | `US-CAT-07`, `US-CAT-08`, `US-SET-06`, `US-SET-07`, `US-SET-08`, `US-SET-09`, `US-AUD-12`, `US-AUD-13`, `US-AUD-16` | Jest, Playwright, Vídeo | ✅ | Jest: settlement-receipts.spec; Vitest: ReceiptPage.test; E2E `settlement/uc17-receipt` (4) | 2026-10-23 |
| **UC18** | Auditoria | F10 | audit | `BR-AUD-01`, `BR-AUD-02`, `BR-AUD-03`, `BR-AUD-04`, `BR-AUD-05`, `BR-AUD-06`, `BR-AUD-07`, `BR-AUD-08`, `BR-QA-10` | `US-BID-13`, `US-AUD-01`, `US-AUD-02`, `US-AUD-03`, `US-AUD-04`, `US-AUD-05`, `US-AUD-06`, `US-AUD-07`, `US-AUD-08`, `US-AUD-09`, `US-AUD-10`, `US-AUD-11`, `US-AUD-12`, `US-AUD-13`, `US-QA-08`, `US-QA-16` | Jest, Playwright, Vídeo | ✅ | Jest: audit.spec, chain.spec, seed.spec; Vitest: AuditPage.test, AuditSeal.test, AuditEntryTable.test; E2E `audit/uc18-audit-integrity` (28) | 2026-10-23 |
| **UC19** | Privacidade | F07, F09, F10 | audit, auctions | `BR-PRIV-01`, `BR-PRIV-02`, `BR-PRIV-03`, `BR-PRIV-04` | `US-AUD-13`, `US-AUD-14`, `US-AUD-15`, `US-AUD-16`, `US-I18N-05` | Jest, Playwright | ✅ | Jest: audit.spec, settlement-receipts.spec; Vitest: room.components.test; E2E `audit/uc19-privacy` (3) + `bidding/uc13-leading-outbid` | 2026-10-23 |
| **UC20** | Resiliência à API externa | F03 | catalog, auctions, audit | `BR-EXT-02`, `BR-EXT-03`, `BR-EXT-04`, `BR-AUD-08` | `US-CAT-04`, `US-CAT-08`, `US-CAT-09`, `US-CAT-10`, `US-SET-09`, `US-AUD-09`, `US-QA-05` | Jest, Playwright, Vídeo | ✅ | Jest: catalog.spec, lots-create.spec; Vitest: ItemSearchPanel.test; E2E `seller/uc20-external-api-down` (3) | 2026-10-23 |
| **UC21** | Tempo real e reconexão | F07 | realtime, auctions | `BR-PERF-03`, `BR-TIME-04` | `US-RT-02`, `US-RT-06`, `US-RT-07`, `US-RT-10`, `US-QA-07` | Playwright, Vídeo | ✅ | Jest: realtime.spec; Vitest: roomReducer.test, serverClock.test; E2E `realtime/uc21-realtime` (4) | 2026-10-23 |
| **UC22** | Primeiro acesso do avaliador | F11 | testing, auth | — | `US-AUD-10`, `US-QA-11`, `US-QA-12`, `US-QA-13`, `US-QA-14`, `US-QA-17` | Playwright, Vídeo | ✅ | Jest: seed.spec; Vitest: —; E2E `evaluator/uc22-first-access` (1) — Um único teste serial com gate exclusivo (reseta o banco). | 2026-10-23 |
| **UC23** | Tentar cancelar lote com lances | F04 | auctions | `BR-LOT-07`, `BR-LOT-08` | `US-LOT-09` | Jest, Playwright | ✅ | Jest: lots-cancel.spec; Vitest: SellerPanelPage.test; E2E `lots/uc23-cancel-with-bids` (4) | 2026-10-23 |
| **UC24** | Busca e filtro (opcional O1) | F05 | auctions | `BR-LOT-05` | `US-LOT-18` | Jest, Playwright | ✅ | Jest: lots-showcase.spec (filtros O1); Vitest: ShowcasePage.test, showcaseParams.test; E2E `showcase/uc24-search-filter` (19) | 2026-10-23 |
| **UC25** | Tema claro e escuro (opcional O5) | F05, F07 | web (shared) | — | `US-QA-18` | Vitest, Playwright | ✅ | Jest: —; Vitest: theme.test; E2E `a11y/a11y (dark mode UC25 + axe claro/escuro)` (3) | 2026-10-23 |
| **UC26** | Visitantes não afetam licitantes | F07 | realtime, auctions | `BR-PERF-01`, `BR-PERF-02`, `BR-PERF-05`, `BR-PERF-06` | `US-RT-03`, `US-RT-08`, `US-RT-09`, `US-QA-07` | Jest, Playwright | 🟡 | Jest: — (nível Jest planejado não existe); Vitest: —; E2E `realtime/uc26-visitor-isolation` (3) — Só E2E, com 20 abas de visitantes; sem teste de carga real. | 2026-10-23 |
| **UC27** | Turnstile | F13 | security | `BR-SEC-01`, `BR-SEC-02`, `BR-SEC-03`, `BR-SEC-04`, `BR-SEC-05`, `BR-SEC-06`, `BR-SEC-07`, `BR-SEC-08`, `BR-SEC-09`, `BR-QA-12` | `US-SEC-01`, `US-SEC-02`, `US-SEC-03`, `US-SEC-04`, `US-SEC-05`, `US-SEC-06`, `US-SEC-07`, `US-SEC-08`, `US-SEC-09`, `US-QA-03`, `US-QA-10` | Jest, Vitest, Playwright | 🟡 | Jest: turnstile.spec (34); Vitest: api.test, VerificationFailedPage.test; E2E `security/uc27-turnstile` (30) — "Duplicado" e "Cloudflare fora" só em Jest (Cloudflare simulado): as chaves de teste não permitem provocá-los no E2E. | 2026-10-23 |

## 2. Cenários por caso de uso

Cada cenário vira (pelo menos) um teste. Marque a caixa quando houver evidência automatizada.

### UC01 — Cadastro

Níveis: Jest, Vitest, Playwright · Features: F01

- [x] Cadastro como licitante
- [x] Cadastro como leiloeiro
- [x] E-mail duplicado (`EMAIL_ALREADY_REGISTERED`)
- [x] Senha curta (`VALIDATION_FAILED`)
- [x] Campos vazios (`VALIDATION_FAILED`)

### UC02 — Login, logout e sessão

Níveis: Jest, Playwright · Features: F01

- [x] Login válido
- [x] Credenciais inválidas (`INVALID_CREDENTIALS`)
- [x] Logout
- [x] Sessão mantida após recarregar
- [x] Ausência de recuperação de senha

### UC03 — Acesso por papel

Níveis: Jest, Vitest, Playwright · Features: F01

- [x] Visitante em área restrita vai ao login
- [x] Licitante não acessa o painel
- [x] Leiloeiro não acessa a carteira nem dá lance
- [x] Menus conforme permissões
- [x] Servidor confere de novo (`FORBIDDEN` / `AUTH_REQUIRED`)
- [ ] Novo papel como dado _(lacuna: sem teste dedicado; mecanismo coberto por `bidding.spec.ts` e provado pelo validador)_

### UC04 — Depositar

Níveis: Jest, Playwright · Features: F02

- [x] Depósito válido
- [x] Depósito zero
- [x] Depósito negativo
- [x] Mais de 2 casas decimais
- [x] Reenvio idempotente

### UC05 — Carteira e extrato

Níveis: Jest, Playwright · Features: F02

- [x] Saldos após depositar (500/0/500)
- [x] Após liderar com 200 (500/200/300)
- [x] Após ser superado (500/0/500)
- [x] Após arrematar 200 (total 300)
- [x] Extrato paginado

### UC06 — Buscar itens

Níveis: Jest, Vitest, Playwright · Features: F03

- [x] Resultados normalizados
- [x] Resultado vazio
- [x] API fora (`SEARCH_UNAVAILABLE` + recentes)
- [x] Limite (`SEARCH_RATE_LIMITED`)
- [x] Item sem imagem
- [x] Item sem título
- [x] Item "Em leilão"
- [x] Busca com pausa de digitação e cache

### UC07 — Criar lote

Níveis: Jest, Vitest, Playwright, Vídeo · Features: F04

- [x] Lote agendado
- [x] Lote começando agora
- [x] Fim anterior ao início
- [x] Valores zero
- [x] Início no passado
- [x] Duração < 5 min
- [x] Item já em lote ativo (`LOT_ITEM_ALREADY_AUCTIONED`)
- [x] Item some (`ITEM_UNAVAILABLE`)
- [x] Revisão com aviso de não edição
- [x] Início que passa durante o preenchimento

### UC08 — Cancelar lote

Níveis: Jest, Playwright · Features: F04

- [x] Cancelar sem lances
- [x] Com lances (`LOT_CANCEL_HAS_BIDS`)
- [x] De outro leiloeiro (`LOT_NOT_OWNED`)
- [x] Encerrado (`LOT_CANCEL_ENDED`)
- [x] Sai da vitrine
- [x] Link direto mostra "lote cancelado"
- [x] Cancelamento × primeiro lance simultâneos

### UC09 — Meus lotes, resultados e total recebido

Níveis: Jest, Playwright · Features: F04, F08

- [x] Lista por estado
- [x] Resultado por lote encerrado
- [x] Total recebido
- [x] Painel vazio

### UC10 — Vitrine

Níveis: Jest, Vitest, Playwright, Vídeo · Features: F05

- [x] Abas e ordens
- [x] Cancelado oculto
- [x] Lote muda de aba sozinho
- [x] Valores atualizam
- [x] Estados vazios
- [x] Paginação
- [x] Contagens por aba

### UC11 — Sala como visitante

Níveis: Playwright · Features: F07

- [x] Leitura da sala sem login
- [x] Tentar dar lance leva ao login
- [x] Volta ao lote com o valor preservado
- [x] Atualização periódica de 5 s

### UC12 — Dar lance

Níveis: Jest, Playwright, Vídeo · Features: F06

- [x] Lance aceito
- [x] Valor inválido (`BID_INVALID_AMOUNT`)
- [x] Lote não iniciado (`BID_LOT_NOT_STARTED`)
- [x] Lote encerrado (`BID_LOT_ENDED`)
- [x] Lote cancelado (`BID_LOT_CANCELLED`)
- [x] Já ganhando (`BID_ALREADY_LEADING`)
- [x] Abaixo do mínimo (`BID_BELOW_MINIMUM`)
- [x] Saldo insuficiente (`BID_INSUFFICIENT_BALANCE`)
- [x] Leiloeiro (`BID_AUCTIONEER_NOT_ALLOWED`)
- [x] Visitante (`AUTH_REQUIRED`)
- [x] Duplo clique
- [x] Lances simultâneos

### UC13 — Liderar e ser superado

Níveis: Jest, Playwright, Vídeo · Features: F06, F07

- [x] Indicador "ganhando" e colocação
- [x] Indicador "superado"
- [x] Comprometido e liberado
- [x] Dois lotes sem estourar o saldo

### UC14 — Prorrogação

Níveis: Jest, Playwright, Vídeo · Features: F06

- [x] Lance na janela prorroga +2 min
- [x] Lance fora da janela não prorroga
- [x] Várias prorrogações até 10 min
- [x] Depois do limite o fim fica fixo
- [x] Aviso na sala
- [x] Lance no instante do fim recusado

### UC15 — Encerramento e liquidação

Níveis: Jest, Playwright, Vídeo · Features: F08

- [x] Com vencedor
- [x] Sem lances
- [x] Lote prorrogado
- [x] Sem ninguém conectado
- [x] Sem liquidar duas vezes

### UC16 — Meus arremates

Níveis: Jest, Playwright · Features: F09

- [x] Aba Participando (ganhando/superado)
- [x] Aba Histórico (vencido/perdido)
- [x] Listas vazias
- [x] Copiar link do comprovante

### UC17 — Comprovante

Níveis: Jest, Playwright, Vídeo · Features: F09

- [x] Copiar link
- [x] Abrir em janela anônima
- [x] Sem dados pessoais
- [x] Código inexistente (`RECEIPT_NOT_FOUND`)
- [x] Com a API externa fora

### UC18 — Auditoria

Níveis: Jest, Playwright, Vídeo · Features: F10

- [x] Histórico íntegro
- [x] Valor adulterado
- [x] Autor adulterado
- [x] Horário adulterado
- [x] Lance do meio removido
- [x] Último lance removido
- [x] Lance inserido
- [x] Ordem trocada
- [x] Ponto da quebra
- [x] Sem login
- [x] Lote ao vivo

### UC19 — Privacidade

Níveis: Jest, Playwright · Features: F07, F09, F10

- [x] Pseudônimo estável dentro do lote
- [x] Pseudônimo diferente entre lotes
- [x] "Você" na sala
- [x] Sem nome ou e-mail em páginas públicas

### UC20 — Resiliência à API externa

Níveis: Jest, Playwright, Vídeo · Features: F03

- [x] Vitrine, sala, carteira, auditoria e comprovante funcionam com a API fora
- [x] Busca avisa e oferece itens já consultados
- [x] Imagem com alternativa
- [x] Item some na origem

### UC21 — Tempo real e reconexão

Níveis: Playwright, Vídeo · Features: F07

- [x] Dois usuários veem o lance em até 2 s
- [x] Queda mostra "Reconectando"
- [x] Lance desativado durante a queda
- [x] Ressincroniza ao voltar

### UC22 — Primeiro acesso do avaliador

Níveis: Playwright, Vídeo · Features: F11

- [x] Entrar com os usuários do README
- [x] Ver lotes do seed
- [x] Percorrer o roteiro de avaliação

### UC23 — Tentar cancelar lote com lances

Níveis: Jest, Playwright · Features: F04

- [x] Ação desativada no painel com a razão
- [x] Recusa na API (`LOT_CANCEL_HAS_BIDS`)
- [x] Lance entra com o modal aberto

### UC24 — Busca e filtro (opcional O1)

Níveis: Jest, Playwright · Features: F05

- [x] Busca por texto
- [x] Filtro por preço
- [x] Filtro por tempo restante
- [x] Sem resultado

### UC25 — Tema claro e escuro (opcional O5)

Níveis: Vitest, Playwright · Features: F05, F07

- [x] Alternar tema
- [x] Persistência da escolha
- [x] Contrastes dos indicadores

### UC26 — Visitantes não afetam licitantes

Níveis: Jest, Playwright · Features: F07

- [x] Carga de visitantes não atrasa lances _(somente E2E)_
- [x] Leitura pública falhando não derruba lances
- [x] Auditoria e comprovante não competem com lances

### UC27 — Turnstile

Níveis: Jest, Vitest, Playwright · Features: F13

- [x] Verificação passa
- [x] Verificação falha (`TURNSTILE_FAILED` e tela de falha)
- [x] Token reutilizado _(somente Jest; no E2E a chave de teste aceita o mesmo token)_
- [x] Rotas públicas também protegidas
- [x] Renovação automática
- [x] Sala aberta por mais de 5 min
- [x] Cloudflare indisponível _(Jest: falha fechada; E2E: script do Cloudflare bloqueado no navegador)_

## 3. Resumo por nível de teste

| Nível | Nº de UCs | UCs |
|---|---|---|
| Jest | 23 | UC01, UC02, UC03, UC04, UC05, UC06, UC07, UC08, UC09, UC10, UC12, UC13, UC14, UC15, UC16, UC17, UC18, UC19, UC20, UC23, UC24, UC26, UC27 |
| Vitest | 7 | UC01, UC03, UC06, UC07, UC10, UC25, UC27 |
| Playwright | 27 | UC01, UC02, UC03, UC04, UC05, UC06, UC07, UC08, UC09, UC10, UC11, UC12, UC13, UC14, UC15, UC16, UC17, UC18, UC19, UC20, UC21, UC22, UC23, UC24, UC25, UC26, UC27 |
| Vídeo | 11 | UC07, UC10, UC12, UC13, UC14, UC15, UC17, UC18, UC20, UC21, UC22 |

UC22 (primeiro acesso do avaliador), UC24 (busca e filtro) e UC25 (tema claro e escuro) dependem de itens opcionais ou de entrega: UC24 só se O1 for implementado, UC25 só se O5 for implementado.

### Observações da validação (2026-10-23)

- Execuções reais: Jest = 21 suítes, 302 testes (301 passam, 1 pulado: contrato Scryfall ao vivo, exige `RUN_LIVE=1`); Vitest = 48 arquivos, 454 testes (todos passam). Playwright = 383 testes em 29 arquivos (enumerados e tipados; não reexecutados pelo validador). Detalhes em [validation-report](../delivery/validation-report.md).
- Além de UC01–UC27 o E2E cobre **UC28** (idioma: 35 testes, `e2e/tests/i18n`) e acessibilidade (axe em claro/escuro, teclado, responsivo: 37 testes, `e2e/tests/a11y`), que não constam nesta tabela.
- Níveis planejados sem teste: **Jest para UC26** (só E2E). UC11, UC21 e UC25 estavam planejados sem Jest e assim permanecem.
- UC24 (O1) e UC25 (O5) foram implementados e entram na contagem.
