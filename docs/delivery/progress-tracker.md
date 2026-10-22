# Acompanhamento de progresso — Casa Áurea Leilões

> Status de features, domínios, épicos, opcionais e entregáveis. Todos os itens começam em **⬜ Not started**. Atualize a coluna **Status** e preencha **Evidência** com o link do teste, PR, vídeo ou relatório. Detalhes: [vision](../product/vision.md) · [requirements](../product/requirements.md) · [user-stories](../product/user-stories.md) · [use-cases-and-tests](../product/use-cases-and-tests.md).

## Legenda

| Status | Significado |
|---|---|
| ⬜ Not started | Ainda não iniciado |
| 🟡 In progress | Em desenvolvimento |
| ✅ Done | Implementado, testado e com evidência registrada |
| ⛔ Blocked | Bloqueado (descrever o motivo em Notas) |
| 🚫 Descartado | Fora do escopo por decisão registrada |

Regra de conclusão (**Done**): todas as histórias ligadas estão com Implementado, Testado e Validado marcados; os testes citados passam; a coluna Evidência aponta para o resultado.

## 1. Features (F00–F13)

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| F00 Contrato compartilhado (`packages/shared`: DTOs, schemas, rotas, eventos, erros, constantes) | kernel | — | ⬜ Not started | | Base já criada; revisar contra `requirements.md`. Histórias: `US-QA-19`, `US-I18N-01` a `US-I18N-06` |
| F01 Contas e acesso (+ RBAC) | auth | F00 | ⬜ Not started | | UC01, UC02, UC03 · `US-AUTH-01` a `US-AUTH-12` · `BR-USER`, `BR-RBAC` |
| F02 Carteira | payments | F00, F01 | ⬜ Not started | | UC04, UC05 · `US-WAL-01` a `US-WAL-09` · `BR-WALLET` |
| F03 Catálogo externo | catalog | F00, F01 | ⬜ Not started | | UC06, UC20 · `US-CAT-01` a `US-CAT-10` · `BR-EXT` |
| F04 Lotes + painel do leiloeiro | auctions | F01, F03, F10 | ⬜ Not started | | UC07, UC08, UC09, UC23 · `US-LOT-01` a `US-LOT-13`, `US-SET-12` · `BR-LOT` |
| F05 Vitrine | auctions | F04 | ⬜ Not started | | UC10, UC24 (O1) · `US-LOT-14` a `US-LOT-18` · `BR-PERF-04` |
| F06 Motor de lances (+ prorrogação) | auctions | F01, F02, F04, F10 | ⬜ Not started | | UC12, UC13, UC14 · `US-BID-01` a `US-BID-19` · `BR-BID`, `BR-TIME` |
| F07 Sala ao vivo | realtime, auctions | F01, F05, F06, F13 | ⬜ Not started | | UC11, UC13, UC21, UC26 · `US-RT-01` a `US-RT-10` · `BR-PERF` |
| F08 Encerramento e liquidação | auctions, payments | F02, F06, F10 | ⬜ Not started | | UC15 · `US-SET-01` a `US-SET-05`, `US-SET-11` · `BR-SETTLE` |
| F09 Meus arremates e comprovante público | auctions | F08, F10 | ⬜ Not started | | UC16, UC17 · `US-SET-06` a `US-SET-10` · `BR-SETTLE-06` |
| F10 Auditoria | audit | F00 | ⬜ Not started | | UC18, UC19 · `US-AUD-01` a `US-AUD-16` · `BR-AUD`, `BR-PRIV` |
| F11 Entrega (seed, deploy, README, declaração de IA) | testing (e todos) | F01 a F10, F12, F13 | ⬜ Not started | | UC22 · `US-QA-11` a `US-QA-17` |
| F12 Testes (Jest + SWC, Vitest, Playwright) | testing | F00; domínios testados | ⬜ Not started | | UC01 a UC27 · `US-QA-01` a `US-QA-10` · `BR-QA` |
| F13 Turnstile invisível | security | F00 | ⬜ Not started | | UC27 · `US-SEC-01` a `US-SEC-09` · `BR-SEC` |

## 2. Domínios

Mapa de domínios em [flows.md](../product/flows.md) (diagrama 15) e no `CLAUDE.md` §1. Um domínio só fica **Done** quando todas as suas features estão Done.

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| Kernel compartilhado (prisma, relógio, erros, pipe zod, decorators, pseudônimo) | kernel | — | ⬜ Not started | | Usado por todos os domínios |
| `auth` — cadastro, login, sessão, RBAC, AuthGuard global | auth | kernel | ⬜ Not started | | F01 |
| `payments` — carteira, depósito, extrato, commit/release/settle atômicos | payments | kernel, realtime | ⬜ Not started | | F02, parte de F08 |
| `catalog` — provedor Scryfall, normalização, cache, modo de teste | catalog | kernel | ⬜ Not started | | F03 |
| `audit` — cadeia de hashes HMAC, verificação, visão pública | audit | kernel | ⬜ Not started | | F10 |
| `auctions` — lotes, vitrine, motor de lances, liquidação, comprovantes, meus lances, read model | auctions | kernel, payments, audit, catalog, realtime | ⬜ Not started | | F04, F05, F06, F08, F09 |
| `security` — Turnstile invisível, guard global, passe de leitura | security | kernel | ⬜ Not started | | F13 |
| `realtime` — gateway Socket.IO e `RealtimeService` | realtime | auth, auctions (read model) | ⬜ Not started | | F07 |
| `testing` — endpoints `/api/test/*` (reset, clock, run-closer, catalog) apenas com `TEST_MODE=1` | testing | todos | ⬜ Not started | | F12 |
| Web shell — router, providers (Query, i18n, Auth, Toast, Turnstile), layout | web (app) | domínios web | ⬜ Not started | | Transversal |
| Web `shared/ui` — kit de componentes reutilizáveis e tokens de design | web (shared) | — | ⬜ Not started | | Transversal; `design/styles.css` |
| Web i18n — locales `en` e `pt-BR`, paridade de chaves | web (shared) | — | ⬜ Not started | | `US-I18N-01` a `US-I18N-06` |

## 3. Épicos de histórias

Total: **140 histórias** em 11 épicos. Detalhes e critérios em [user-stories.md](../product/user-stories.md).

| Épico | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| `AUTH` — Conta e acesso (Auth & Access) | auth | F01 | ⬜ Not started | | 12 histórias (`US-AUTH-01` a `US-AUTH-12`) |
| `WAL` — Carteira (Payments / Wallet) | payments | F02 | ⬜ Not started | | 9 histórias (`US-WAL-01` a `US-WAL-09`) |
| `CAT` — Catálogo externo (Catalog) | catalog | F03 | ⬜ Not started | | 10 histórias (`US-CAT-01` a `US-CAT-10`) |
| `LOT` — Lotes e vitrine (Lots & Showcase) | auctions | F04, F05, F01, F03 | ⬜ Not started | | 18 histórias (`US-LOT-01` a `US-LOT-18`) |
| `BID` — Lances e prorrogação (Bidding & Anti-sniping) | auctions | F02, F04, F10 | ⬜ Not started | | 19 histórias (`US-BID-01` a `US-BID-19`) |
| `RT` — Tempo real (Real-time) | realtime | F06, F13 | ⬜ Not started | | 10 histórias (`US-RT-01` a `US-RT-10`) |
| `SET` — Liquidação e comprovantes (Settlement & Receipts) | auctions, payments | F06, F10 | ⬜ Not started | | 12 histórias (`US-SET-01` a `US-SET-12`) |
| `AUD` — Auditoria e privacidade (Audit & Privacy) | audit | F00 | ⬜ Not started | | 16 histórias (`US-AUD-01` a `US-AUD-16`) |
| `SEC` — Segurança anti-bot (Turnstile) | security | F00 | ⬜ Not started | | 9 histórias (`US-SEC-01` a `US-SEC-09`) |
| `I18N` — Internacionalização | web (shared) | F00 | ⬜ Not started | | 6 histórias (`US-I18N-01` a `US-I18N-06`) |
| `QA` — Qualidade e entrega (Quality & Delivery) | testing | F01 a F10, F13 | ⬜ Not started | | 19 histórias (`US-QA-01` a `US-QA-19`) |

## 4. Itens opcionais

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| O1 Busca e filtros na vitrine | auctions | F05 | ⬜ Not started | | UC24 · `US-LOT-18` |
| O2 Cancelar lote com lances e estornar | — | — | 🚫 Descartado | `BR-LOT-08` | Lote com lances não pode ser cancelado |
| O3 Docker Compose | testing (entrega) | F11 | ⬜ Not started | | UC22 · `US-QA-17` |
| O4 Testes automatizados | testing | — | Virou a feature F12 | | Obrigatório |
| O5 Modo escuro (`data-theme`) | web (shared) | F05, F07 | ⬜ Not started | | UC25 · `US-QA-18` |

## 5. Entregáveis

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| Seed de demonstração (1 leiloeiro, 2 licitantes, lotes ao vivo/agendado/encerrado) e comando de reset | testing | F01 a F10 | ⬜ Not started | | UC22 · `US-QA-11` |
| Deploy público | testing (entrega) | F01 a F13 | ⬜ Not started | | `US-QA-13` · registrar a URL em Evidência |
| README (config, usuários de teste, API e limites, técnica de auditoria e como adulterar, decisões ambíguas, limitações, testes, chaves Turnstile, roteiro de avaliação) | testing (entrega) | F01 a F13 | ⬜ Not started | | `US-QA-14`, `US-AUD-10` |
| Declaração de uso de IA | testing (entrega) | — | ⬜ Not started | | `US-QA-15` |
| Vídeos de demonstração em `docs/delivery/videos/` e índice | testing | F12 | ⬜ Not started | | `US-QA-16` · `npm run demo -w @leiloes/e2e` |
| Matriz de rastreabilidade (BR → teste) em `docs/delivery/` | testing | F12 | ⬜ Not started | | `US-QA-01` · resultado da etapa de validação |
| Chaves de teste e documentação do Turnstile (`docs/engineering/security-turnstile.md`) | security | F13 | ⬜ Not started | | `US-SEC-08`, `US-QA-10` |

## 6. Portões de qualidade

| Portão | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| 99 regras `BR-*` com ≥ 1 teste automatizado e citadas no código | testing | F12 | ⬜ Not started | | `BR-QA-01` · [requirements-index](../product/requirements-index.md) |
| 27 casos de uso com E2E (sucesso + cada recusa) | testing | F12 | ⬜ Not started | | UC24 e UC25 só se O1 e O5 forem feitos · [use-cases-and-tests](../product/use-cases-and-tests.md) |
| Cenário de aceite do motor de lances (lance inicial 100, incremento 10) passa por inteiro | auctions | F06 | ⬜ Not started | | `US-BID-01` a `US-BID-14` |
| Sete formas de adulteração detectadas com o ponto da quebra | audit | F10 | ⬜ Not started | | UC18 · `US-AUD-04` a `US-AUD-07` |
| Paridade de chaves `en` e `pt-BR` | web (shared) | F00 | ⬜ Not started | | `US-I18N-02` |
| Um comando roda Vitest, Jest e Playwright; falha de E2E gera screenshot e trace | testing | F12 | ⬜ Not started | | `US-QA-09` |
| Com a API externa fora do ar, vitrine, sala, carteira, auditoria e comprovante funcionam | catalog, auctions, audit | F03, F10 | ⬜ Not started | | UC20 |
| Atualização de logados ≤ 2 s e visitantes sem impacto em lances | realtime | F07 | ⬜ Not started | | UC21, UC26 |

## 7. Resumo (preencher manualmente)

| Seção | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| Features | 14 | 14 | 0 | 0 | 0 |
| Domínios | 12 | 12 | 0 | 0 | 0 |
| Épicos | 11 | 11 | 0 | 0 | 0 |
| Opcionais ativos (O1, O3, O5) | 3 | 3 | 0 | 0 | 0 |
| Entregáveis | 7 | 7 | 0 | 0 | 0 |
| Portões de qualidade | 8 | 8 | 0 | 0 | 0 |
