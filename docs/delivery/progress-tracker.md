# Acompanhamento de progresso — Casa Áurea Leilões

> Status de features, domínios, épicos, opcionais e entregáveis, atualizado pela **validação independente de 2026-10-23**. Evidência detalhada: [requirements-traceability](requirements-traceability.md) (matriz BR/F/UC) e [validation-report](validation-report.md) (comandos, lacunas, desvios). Fontes: [vision](../product/vision.md) · [requirements](../product/requirements.md) · [user-stories](../product/user-stories.md) · [use-cases-and-tests](../product/use-cases-and-tests.md).

## Legenda

| Status | Significado |
|---|---|
| ⬜ Not started | Ainda não iniciado |
| 🟡 In progress / Parcial | Implementado com lacuna descrita, ou em andamento |
| ✅ Done | Implementado, testado e com evidência registrada |
| ⛔ Blocked | Bloqueado (descrever o motivo em Notas) |
| 🚫 Descartado | Fora do escopo por decisão registrada |

Regra de conclusão (**Done**): todas as histórias ligadas estão com Implementado, Testado e Validado marcados; os testes citados passam; a coluna Evidência aponta para o resultado.

**Ressalva geral da validação:** Jest (302 testes, 301 passam, 1 pulado por desenho) e Vitest (454 testes) foram **executados** e passam. Os 383 testes Playwright foram **enumerados e tipados, mas não reexecutados** pelo validador; o build da imagem Docker não foi verificado (daemon parado). "Done" para itens cobertos por E2E significa cobertura verificada por leitura, pendente de uma execução limpa da suíte.

## 1. Features (F00–F13)

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| F00 Contrato compartilhado (`packages/shared`: DTOs, schemas, rotas, eventos, erros, constantes) | kernel | — | ✅ Done | [`packages/shared/src`](../../packages/shared/src) · [`api-contract.md`](../engineering/api-contract.md) · `parity.test.ts` | Pacote sem testes próprios (coberto pelos consumidores). Histórias: `US-QA-19`, `US-I18N-01` a `US-I18N-06` |
| F01 Contas e acesso (+ RBAC) | auth | F00 | ✅ Done | [`auth.spec.ts`](../../apps/api/src/domains/auth/__tests__/auth.spec.ts) · E2E `uc01`, `uc02`, `uc03` (64) · [traceability §2](requirements-traceability.md#2-features-f00f13) | Papéis como dados provados pelo validador; sem teste dedicado no repo (G8) |
| F02 Carteira | payments | F00, F01 | ✅ Done | [`payments.spec.ts`](../../apps/api/src/domains/payments/__tests__/payments.spec.ts) (30) · E2E `uc04`, `uc05` (22) | Extrato do leiloeiro não visível (BR-WALLET-07 🟡, G11) |
| F03 Catálogo externo | catalog | F00, F01 | ✅ Done | [`catalog.spec.ts`](../../apps/api/src/domains/catalog/__tests__/catalog.spec.ts) (26) · E2E `uc06`, `uc20` (15) | Contrato Scryfall ao vivo pulado por padrão (`RUN_LIVE=1`) |
| F04 Lotes + painel do leiloeiro | auctions | F01, F03, F10 | ✅ Done | `lots-create/cancel/seller-panel.spec` (38) · E2E `uc07`, `uc08`, `uc09`, `uc23` (48) | |
| F05 Vitrine | auctions | F04 | ✅ Done | [`lots-showcase.spec.ts`](../../apps/api/src/domains/auctions/__tests__/lots-showcase.spec.ts) (15) · E2E `uc10` (22), `uc24` (19) | Inclui o opcional O1 |
| F06 Motor de lances (+ prorrogação) | auctions | F01, F02, F04, F10 | ✅ Done | [`bidding.spec.ts`](../../apps/api/src/domains/auctions/__tests__/bidding.spec.ts), `bidding-time.spec`, `bidding-concurrency.spec` (34) · E2E `uc12`, `uc13`, `uc14` (29) | Cenário de aceite 100/10 coberto |
| F07 Sala ao vivo | realtime, auctions | F01, F05, F06, F13 | ✅ Done | [`realtime.spec.ts`](../../apps/api/src/domains/realtime/__tests__/realtime.spec.ts) (19) · Vitest `roomReducer`, `RoomPage` · E2E `uc11`, `uc21`, `uc26` (13) | |
| F08 Encerramento e liquidação | auctions, payments | F02, F06, F10 | ✅ Done | `settlement.spec`, `settlement-ticker.spec` (16) · E2E `uc15` (4) | Idempotente e concorrente testado |
| F09 Meus arremates e comprovante público | auctions | F08, F10 | ✅ Done | [`settlement-receipts.spec.ts`](../../apps/api/src/domains/auctions/__tests__/settlement-receipts.spec.ts) (10) · E2E `uc16`, `uc17` (8) | |
| F10 Auditoria | audit | F00 | ✅ Done | [`audit.spec.ts`](../../apps/api/src/domains/audit/__tests__/audit.spec.ts) (33), `chain.spec` (16) · E2E `uc18` (28), `uc19` (3) | 7 formas de adulteração + âncoras |
| F11 Entrega (seed, deploy, README, declaração de IA) | testing (e todos) | F01 a F10, F12, F13 | 🟡 In progress | Seed: [`seed.spec.ts`](../../apps/api/src/seed/__tests__/seed.spec.ts) (12) · UC22 E2E · [`README.md`](../../README.md) | **Deploy público não feito (G1)**; README com imagens quebradas e `AUTHOR` pendente (G3, G5); vídeos em produção (G4) |
| F12 Testes (Jest + SWC, Vitest, Playwright) | testing | F00; domínios testados | ✅ Done | Jest 302 · Vitest 454 · Playwright 383 (enumerados) · [`/api/test/*`](../../apps/api/src/domains/testing) | Execução E2E a confirmar (G2) |
| F13 Turnstile invisível | security | F00 | ✅ Done | [`turnstile.spec.ts`](../../apps/api/src/domains/security/__tests__/turnstile.spec.ts) (34) · E2E `uc27` (30) · enumeração de rotas: [report §3.1](validation-report.md#31-turnstile-cobre-todas-as-rotas) | 21/21 rotas protegidas; BR-SEC-07 e BR-QA-12 🟡 |

## 2. Domínios

Mapa de domínios em [flows.md](../product/flows.md) (diagrama 15), no `CLAUDE.md` §1 e em [architecture.md](../engineering/architecture.md). Um domínio só fica **Done** quando todas as suas features estão Done.

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| Kernel compartilhado (prisma, relógio, erros, pipe zod, decorators, pseudônimo) | kernel | — | ✅ Done | [`apps/api/src/shared`](../../apps/api/src/shared) · `test/smoke.spec.ts` | `new Date()` só em `ClockService` e no throttle do Scryfall |
| `auth` — cadastro, login, sessão, RBAC, AuthGuard global | auth | kernel | ✅ Done | [`domains/auth`](../../apps/api/src/domains/auth) · F01 | `domain/` e `infrastructure/` vazios |
| `payments` — carteira, depósito, extrato, commit/release/settle atômicos | payments | kernel, realtime | ✅ Done | [`domains/payments`](../../apps/api/src/domains/payments) · F02 | |
| `catalog` — provedor Scryfall, normalização, cache, modo de teste | catalog | kernel | ✅ Done | [`domains/catalog`](../../apps/api/src/domains/catalog) · F03 | Lê `lots` (D2) |
| `audit` — cadeia de hashes HMAC, verificação, visão pública | audit | kernel | ✅ Done | [`domains/audit`](../../apps/api/src/domains/audit) · F10 | Depende de `auctions` e escreve `lots.chainHead` (N1/D1 no report §8) |
| `auctions` — lotes, vitrine, motor de lances, liquidação, comprovantes, meus lances, read model | auctions | kernel, payments, audit, catalog, realtime | ✅ Done | [`domains/auctions`](../../apps/api/src/domains/auctions) · F04–F09 | Também usa `auth` (fora da tabela do CLAUDE.md) |
| `security` — Turnstile invisível, guard global, passe de leitura | security | kernel | ✅ Done | [`domains/security`](../../apps/api/src/domains/security) · F13 | |
| `realtime` — gateway Socket.IO e `RealtimeService` | realtime | auth, auctions (read model) | ✅ Done | [`domains/realtime`](../../apps/api/src/domains/realtime) · F07 | Também usa `security` |
| `testing` — endpoints `/api/test/*` (reset, clock, run-closer, catalog) apenas com `TEST_MODE=1` | testing | todos | ✅ Done | [`domains/testing`](../../apps/api/src/domains/testing) · `testing.spec.ts` (7) | `run-closer` só testado no formato da resposta |
| Web shell — router, providers (Query, i18n, Auth, Toast, Turnstile), layout | web (app) | domínios web | ✅ Done | [`apps/web/src/app`](../../apps/web/src/app) · `router.test` (15), `Header*.test` | |
| Web `shared/ui` — kit de componentes reutilizáveis e tokens de design | web (shared) | — | ✅ Done | [`shared/ui`](../../apps/web/src/shared/ui) (20 componentes) · 37 testes de UI · [traceability §6.5](requirements-traceability.md#65-e5--componentes-reutilizáveis) | `SectionHeader` sem uso |
| Web i18n — locales `en` e `pt-BR`, paridade de chaves | web (shared) | — | ✅ Done | [`parity.test.ts`](../../apps/web/src/shared/i18n/parity.test.ts) (32) · 618 chaves por idioma | `US-I18N-01` a `US-I18N-06` |

## 3. Épicos de histórias

Total: **140 histórias** em 11 épicos (132 ✅, 7 🟡, 1 ⬜). Detalhes e critérios em [user-stories](../product/user-stories.md); o status por história foi preenchido pela validação (por regra e por caso de uso, não critério a critério).

| Épico | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| `AUTH` — Conta e acesso (Auth & Access) | auth | F01 | ✅ Done | 12/12 ✅ | |
| `WAL` — Carteira (Payments / Wallet) | payments | F02 | ✅ Done | 9/9 ✅ | |
| `CAT` — Catálogo externo (Catalog) | catalog | F03 | ✅ Done | 10/10 ✅ | |
| `LOT` — Lotes e vitrine (Lots & Showcase) | auctions | F04, F05, F01, F03 | ✅ Done | 18/18 ✅ | |
| `BID` — Lances e prorrogação (Bidding & Anti-sniping) | auctions | F02, F04, F10 | ✅ Done | 19/19 ✅ | |
| `RT` — Tempo real (Real-time) | realtime | F06, F13 | ✅ Done | 10/10 ✅ | |
| `SET` — Liquidação e comprovantes (Settlement & Receipts) | auctions, payments | F06, F10 | ✅ Done | 12/12 ✅ | |
| `AUD` — Auditoria e privacidade (Audit & Privacy) | audit | F00 | ✅ Done | 16/16 ✅ | |
| `SEC` — Segurança anti-bot (Turnstile) | security | F00 | 🟡 In progress | 8/9 ✅ | `US-SEC-07` 🟡 (BR-SEC-07: leituras com passe válido sobrevivem ao Cloudflare fora) |
| `I18N` — Internacionalização | web (shared) | F00 | ✅ Done | 6/6 ✅ | |
| `QA` — Qualidade e entrega (Quality & Delivery) | testing | F01 a F10, F13 | 🟡 In progress | 12/19 ✅ | 🟡 `US-QA-01` (rastreio), `US-QA-10` (chaves 2x/3x), `US-QA-14` (README), `US-QA-15` (IA), `US-QA-16` (vídeos), `US-QA-17` (compose não construído); ⬜ `US-QA-13` (deploy) |

## 4. Itens opcionais

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| O1 Busca e filtros na vitrine | auctions | F05 | ✅ Done | `lots-showcase.spec` (6 de filtros) · E2E `uc24` (19) | UC24 · `US-LOT-18` |
| O2 Cancelar lote com lances e estornar | — | — | 🚫 Descartado | `BR-LOT-08` | Lote com lances não pode ser cancelado |
| O3 Docker Compose | testing (entrega) | F11 | 🟡 In progress | [`docker-compose.yml`](../../docker-compose.yml) (`docker compose config` válido) · [`Dockerfile`](../../Dockerfile) | Build e subida **não verificados** (daemon parado). UC22 · `US-QA-17` |
| O4 Testes automatizados | testing | — | ✅ Done | Virou a feature F12 | Obrigatório |
| O5 Modo escuro (`data-theme`) | web (shared) | F05, F07 | ✅ Done | [`theme.test.tsx`](../../apps/web/src/shared/lib/theme.test.tsx) (11) · E2E UC25 (3) + axe claro/escuro | UC25 · `US-QA-18` |

## 5. Entregáveis

| Item | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| Seed de demonstração (1 leiloeiro, 2 licitantes, lotes ao vivo/agendado/encerrado) e comando de reset | testing | F01 a F10 | ✅ Done | [`seed/scenario.ts`](../../apps/api/src/seed/scenario.ts) · `seed.spec.ts` (12) · `npm run db:seed`, `POST /api/test/reset`, `SEED_ON_BOOT` | 18 lotes, 3 usuários, auditoria íntegra. UC22 · `US-QA-11` |
| Deploy público | testing (entrega) | F01 a F13 | ⬜ Not started | [`deploy.md`](../engineering/deploy.md) (guia) · README com `TODO-your-deploy-url` | **Pendente (G1)**: precisa de conta no host e widget Turnstile Invisible. `US-QA-13` |
| README (config, usuários de teste, API e limites, técnica de auditoria e como adulterar, decisões ambíguas, limitações, testes, chaves Turnstile, roteiro de avaliação) | testing (entrega) | F01 a F13 | 🟡 In progress | [`README.md`](../../README.md), [`README.pt-BR.md`](../../README.pt-BR.md) · [report §5](validation-report.md#5-precisão-do-readme-cada-afirmação-conferida-contra-o-código) | Conteúdo exato; 6 imagens quebradas, URL de deploy `TODO` (G1, G3) |
| Declaração de uso de IA | testing (entrega) | — | 🟡 In progress | README, seção "AI usage declaration" | Falta o autor confirmar o item "What was reviewed" e remover o comentário `AUTHOR` (G5) |
| Vídeos de demonstração em `docs/delivery/videos/` e índice | testing | F12 | 🟡 In progress | [`docs/delivery/videos`](videos) · [report §6](validation-report.md#6-vídeos-de-demonstração) | Em produção por outros agentes; sem índice ainda (G4). `npm run demo -w @leiloes/e2e` |
| Matriz de rastreabilidade (BR → teste) em `docs/delivery/` | testing | F12 | ✅ Done | [`requirements-traceability.md`](requirements-traceability.md) · [`validation-report.md`](validation-report.md) | 95 ✅ / 4 🟡 de 99 regras |
| Chaves de teste e documentação do Turnstile (`docs/engineering/security-turnstile.md`) | security | F13 | ✅ Done | [`security-turnstile.md`](../engineering/security-turnstile.md) · [`deploy.md` §3](../engineering/deploy.md) | `US-SEC-08`, `US-QA-10` |

## 6. Portões de qualidade

| Portão | Domínio responsável | Depende de | Status | Evidência | Notas |
|---|---|---|---|---|---|
| 99 regras `BR-*` com ≥ 1 teste automatizado e citadas no código | testing | F12 | 🟡 In progress | [traceability §1](requirements-traceability.md#1-regras-de-negócio) | Todas têm teste; 21 não citadas no código e 12 não citadas em teste (G7). `BR-QA-01` · [requirements-index](../product/requirements-index.md) |
| 27 casos de uso com E2E (sucesso + cada recusa) | testing | F12 | 🟡 In progress | [traceability §3](requirements-traceability.md#3-casos-de-uso-uc01uc27) · [use-cases-and-tests](../product/use-cases-and-tests.md) | Cobertura completa (383 testes enumerados); **execução a confirmar (G2)**; UC03, UC26, UC27 com lacuna descrita |
| Cenário de aceite do motor de lances (lance inicial 100, incremento 10) passa por inteiro | auctions | F06 | ✅ Done | `bidding.spec.ts` "F06 acceptance scenario, step by step" · `bidding-time.spec.ts` · `bidding-concurrency.spec.ts` | `US-BID-01` a `US-BID-14` |
| Sete formas de adulteração detectadas com o ponto da quebra | audit | F10 | ✅ Done | `audit.spec.ts`, `chain.spec.ts`, E2E `uc18` (28 testes, cada forma em 3 variantes) | UC18 · `US-AUD-04` a `US-AUD-07` |
| Paridade de chaves `en` e `pt-BR` | web (shared) | F00 | ✅ Done | `parity.test.ts` (32 testes) · 618 chaves por idioma · E2E UC28 (35) | `US-I18N-02` |
| Um comando roda Vitest, Jest e Playwright; falha de E2E gera screenshot e trace | testing | F12 | ✅ Done | `npm test` (raiz) · [`playwright.config.ts`](../../e2e/playwright.config.ts): `trace: retain-on-failure`, `screenshot: only-on-failure`, relatório HTML | Configuração verificada; comando completo não executado. `US-QA-09` |
| Com a API externa fora do ar, vitrine, sala, carteira, auditoria e comprovante funcionam | catalog, auctions, audit | F03, F10 | ✅ Done | E2E `uc20` (3), `uc17` ("receipt stays readable when the external catalog is down") · Jest `catalog.spec`, `lots-create.spec` | UC20 |
| Atualização de logados ≤ 2 s e visitantes sem impacto em lances | realtime | F07 | ✅ Done | E2E `uc21` (4), `uc26` (3) | UC21, UC26; sem teste de carga real (G13) |

## 7. Resumo

| Seção | Total | ⬜ | 🟡 | ✅ | ⛔ |
|---|---|---|---|---|---|
| Features | 14 | 0 | 1 | 13 | 0 |
| Domínios | 12 | 0 | 0 | 12 | 0 |
| Épicos | 11 | 0 | 2 | 9 | 0 |
| Opcionais ativos (O1, O3, O5) | 3 | 0 | 1 | 2 | 0 |
| Entregáveis | 7 | 1 | 3 | 3 | 0 |
| Portões de qualidade | 8 | 0 | 2 | 6 | 0 |

Lacunas abertas, em ordem de gravidade (detalhe e esforço em [validation-report §7](validation-report.md#7-lacunas-ordenadas-por-gravidade)): G1 deploy público · G2 confirmar execução E2E e build Docker · G3 imagens do README · G4 vídeos e índice · G5 declaração de IA · G6 fronteiras de domínio · G7 citações `BR-*` · G8 testes de RBAC no repo · G9 guarda de configuração em produção.
