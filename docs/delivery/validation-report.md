# Relatório de validação independente

> Data: 2026-10-23 · Escopo: todo o repositório (`apps/`, `packages/`, `e2e/`, `docs/`, README, deploy) contra o desafio, o [CLAUDE.md](../../CLAUDE.md), os documentos de produto e os pedidos extras do usuário. O validador **não alterou código de produto** (`apps/`, `packages/`); só `docs/delivery/**`, as colunas de resultado de [use-cases-and-tests](../product/use-cases-and-tests.md) e a coluna de status de [user-stories](../product/user-stories.md). Matriz completa: [requirements-traceability](requirements-traceability.md). Acompanhamento: [progress-tracker](progress-tracker.md).

## 1. Resumo executivo

**Veredito: atendido em sua quase totalidade; 1 item obrigatório não atendido (deploy público) e alguns parciais.** Nenhuma regra de negócio está ausente e nenhum teste executado falha.

| Escopo | Total | ✅ Atendido | 🟡 Parcial | ❌ Não atendido |
|---|---|---|---|---|
| Regras `BR-*` | 99 | 95 | 4 (BR-WALLET-07, BR-SEC-07, BR-QA-01, BR-QA-12) | 0 |
| Features F00–F13 | 14 | 13 | 1 (F11 Entrega) | 0 |
| Casos de uso UC01–UC27 | 27 | 24 | 3 (UC03, UC26, UC27) | 0 |
| Histórias de usuário | 140 | 132 | 7 | 1 (US-QA-13 deploy) |
| Itens obrigatórios do desafio | 23 | 20 | 2 (README, declaração de IA) | 1 (deploy público) |
| Opcionais O1–O5 | 5 | 3 (O1, O4, O5) | 1 (O3) | 0 (+ O2 descartado) |
| Pedidos extras do usuário | 16 | 10 | 5 | 0 (+ vídeos ⏳ em andamento) |

Principais pontos:

1. **Não atendido:** não há **deploy público** (README com `https://TODO-your-deploy-url`); os artefatos (Dockerfile, compose, `deploy.md`) existem.
2. **Não verificado por mim:** a **execução** dos 383 testes Playwright (enumerados e tipados, mas as pilhas E2E estavam em uso por outros agentes) e o **build da imagem Docker** (daemon parado). Jest e Vitest foram executados e passam.
3. **Parciais relevantes:** README com 6 imagens quebradas e comentário `AUTHOR` pendente; 21 regras não citadas no código e 12 não citadas em teste (regra dura 0.6); fronteiras de domínio com ciclos e uma escrita de `audit` em tabela de `auctions`; BR-SEC-07 e BR-WALLET-07 atendidas só em parte por decisão documentada.
4. **Pontos fortes verificados:** motor de lances, liquidação, auditoria (7 formas de adulteração + âncoras), Turnstile em 21/21 rotas protegidas, paridade i18n (618 chaves por idioma), RBAC extensível por dados (provado), reuso do kit de UI, código e API em inglês.

## 2. Como cada verificação foi feita (comandos e resultados)

| # | Verificação | Comando | Resultado |
|---|---|---|---|
| 1 | Testes da API (Jest + @swc/jest) | `npm test -w @leiloes/api` (e `npx jest --json` para contagem por arquivo) | 21 suítes, **302 testes: 301 passam, 1 pulado, 0 falham** (~12 s). O pulado é `describe.skip` do contrato Scryfall ao vivo (`RUN_LIVE=1`). Rodado 2 vezes, igual |
| 2 | Testes do web (Vitest) | `npm test -w @leiloes/web` | 48 arquivos, **454 testes passam** (~5 s); `parity.test.ts` = 32 |
| 3 | Typecheck | `npm run typecheck -w @leiloes/web`, `-w @leiloes/api`, `-w @leiloes/e2e`, `tsc --noEmit -p packages/shared` | sem erros |
| 4 | Build | `tsc -p apps/api/tsconfig.build.json --outDir /tmp/…` e `vite build --outDir /tmp/…` | OK (bundle principal 458 kB, 142 kB gzip; páginas em chunks lazy). **Não rodei `npm run build` na árvore** para não sobrescrever `dist/` usado pelas pilhas E2E em execução |
| 5 | Testes E2E | `playwright test --list --project=chromium` | **383 testes em 29 arquivos** (UC01–UC27 + UC28 idioma 35 + a11y 37 + smoke 2). **Não executados.** O relatório HTML existente em `e2e/playwright-report` é de uma gravação de vídeo, não da suíte |
| 6 | Docker | `docker compose config -q`; `docker build` | compose válido; **build impossível** (`Cannot connect to the Docker daemon`) |
| 7 | Português em código | `grep -rnP "[àáâãäçéêíóôõúü…]"` e varredura de palavras de domínio em `apps/`, `packages/`, `e2e/` (exceto locales) | ver [traceability §6.3](requirements-traceability.md#63-e3--inglês-no-código-e-nas-respostas-da-api): 0 palavras em código de produção; marca "Casa Áurea"; 123 linhas em 38 arquivos de teste afirmam texto pt-BR |
| 8 | Rastreio `BR-*` | script que expande citações (`BR-X-NN`, `/NN`, `..NN`) em `apps/`, `packages/`, `e2e/` e as classifica em código, Jest, Vitest, E2E | 89 dos 99 IDs aparecem em algum arquivo; listas de lacunas em §4 |
| 9 | Paridade i18n | `parity.test.ts` + script independente de chaves + resolução estática de `t('…')` | 618 chaves em cada idioma, 0 faltando; 480 de 482 `t()` literais resolvem (2 são comentário) |
| 10 | Links da documentação | script sobre 43 arquivos `.md` | 226 links e 177 caminhos conferidos; **13 quebrados**, 0 âncoras quebradas (§9) |
| 11 | Turnstile por rota | teste temporário (fora do repo) enumerando o roteador Express com `TURNSTILE_ENFORCE=1` | ver §3.1 |
| 12 | RBAC extensível | teste temporário com banco isolado | ver §3.2 |
| 13 | Dependências entre domínios | varredura de `import` cruzado e de `prisma.<modelo>` por domínio, back e front | ver traceability §6.1 |
| 14 | Reuso de UI | varredura de uso de cada componente do kit e de HTML cru nos domínios | ver traceability §6.5 |

## 3. Provas executadas pelo validador

Os testes abaixo **não estão no repositório** (vivem em `/tmp`, apontando para `apps/api/test/app.ts`). Recomendo incorporá-los (§7, G11).

### 3.1 Turnstile cobre todas as rotas

Com `TURNSTILE_ENFORCE=1`, requisição anônima sem token nem passe a cada rota registrada:

```
27 rotas HTTP registradas
21 -> 403 TURNSTILE_FAILED : GET /api/time, GET|POST /api/lots, GET /api/lots/mine, GET /api/lots/:id,
      POST /api/lots/:id/cancel, POST /api/lots/:id/bids, GET /api/lots/:id/audit, GET /api/catalog/{search,recent,items/:source/:id},
      GET /api/wallet, POST /api/wallet/deposit, GET /api/wallet/entries, GET /api/receipts/:code, GET /api/me/bids,
      POST /api/auth/{register,login,logout}, GET /api/auth/{me,roles}
 6 -> isentas: GET /api/health (200), POST /api/turnstile/verify (400 sem token), POST /api/test/{reset,clock,run-closer,catalog}
```

As 4 rotas `/api/test/*` só são isentas e só existem com `TEST_MODE=1`. O handshake do Socket.IO exige sessão e passe (Jest `realtime.spec.ts`, E2E UC27). Não há rotas PUT/PATCH/DELETE nem rota administrativa de papéis (BR-RBAC-08).

### 3.2 RBAC extensível só com dados (3 testes, passam)

1. Papel `moderator` + vínculos com `wallet.view` e `lot.view_own` criados só com `INSERT`/Prisma: login funciona, `/auth/me` devolve exatamente essas duas permissões, `GET /wallet` e `GET /lots/mine` = 200, `POST /wallet/deposit` = 403 `FORBIDDEN` com `data.permission = "wallet.deposit"`, `GET /catalog/search` = 403. Com `publicSignup=false`: ausente de `/auth/roles` e cadastro com ele = 400; após `UPDATE publicSignup=true`: aparece e o cadastro devolve 201.
2. `INSERT` de `wallet.view` em `auctioneer`: `GET /wallet` passa de 403 para 200 na requisição seguinte, sem novo login.
3. Permissão nova (`report.view`) criada como linha e ligada a `bidder` aparece em `/auth/me`.

### 3.3 Português no código

Detalhes e comandos em [traceability §6.3](requirements-traceability.md#63-e3--inglês-no-código-e-nas-respostas-da-api). Resumo: 0 palavras em português em código de produção; exceções: marca "Casa Áurea" (2 arquivos), 123 linhas de teste que validam a tradução pt-BR, e o prefixo "leiloes" em nomes de pacote/banco.

## 4. Lacunas de rastreio (regra dura 0.6)

Regras **cumpridas** mas sem o ID citado:

- **Não citadas no código (21):** BR-USER-01, 02, 04 · BR-AUD-06 · BR-PRIV-04 · BR-RBAC-02, 03, 05, 08 · BR-PERF-01, 02, 05, 06 · BR-QA-01, 02, 04, 05, 09, 10, 11, 12.
- **Não citadas em nenhum teste (12):** BR-RBAC-02, 03, 05, 08 · BR-PERF-06 · BR-QA-01, 02, 03, 04, 05, 08, 11 (as BR-QA são de processo).
- Citadas **só no E2E** (sem Jest/Vitest): BR-USER-01..04, BR-PRIV-04, BR-RBAC-01/04/07, BR-PERF-01/02/05, BR-QA-09/10/12 — nesses casos o comportamento tem teste de servidor (ex.: `auth.spec`, `catalog.spec`), só o ID não consta no título.

## 5. Precisão do README (cada afirmação conferida contra o código)

Conferido em `README.md` e `README.pt-BR.md` (278 linhas cada; mesmos 21 títulos, 12 blocos de código, 51 linhas de tabela e 31 links: paridade estrutural).

**Afirmações confirmadas** (exemplos): pilha e versões (NestJS 10, Prisma 5, React 18, Vite, TanStack Query, i18next, tsup); tabela de 8 domínios; comandos de início rápido (`build:shared`, `db:migrate`, `db:seed`, `dev:api`, `dev:web`) existem; `apps/api/.env` é carregado (verificado: o cliente Prisma popula `PORT`, `JWT_SECRET` etc. a partir de `apps/api/.env` quando o cwd é `apps/api`, o que `npm run -w` garante); usuários e senha do seed (`Demo@12345`), 18 lotes (13 ao vivo, 2 agendados, 2 encerrados, 1 cancelado) e a história de cada lote (`seed.spec.ts`); passos de adulteração (automatizados no seed.spec) e fórmula do hash (HMAC-SHA256 sobre JSON canônico, `GENESIS`, âncoras `chainHead`/`bidCount`); pseudônimo HMAC com 4 hex; código de comprovante de 12 caracteres; Scryfall (User-Agent `CasaAureaLeiloes/1.0`, 100 ms entre chamadas, timeout 5 s, cache de busca 60 s, cache de item 24 h, 12 recentes); regras de prorrogação (2 min / +2 min / teto 10 min / fim exclusivo); ticker de 1 s e recuperação no boot; Turnstile (cabeçalho, `ts_pass` 4 min, rotas isentas, chaves de teste); `TEST_MODE`, `/api/test/*` e modos do catálogo; `npm test` raiz encadeia api, web e e2e; portas 3201/5201 e banco `leiloes_e2e` (padrões); relatório HTML com screenshot e trace.

**Afirmações incorretas, pendentes ou não verificáveis:**

| # | Onde | Problema | Gravidade |
|---|---|---|---|
| R1 | Linha 7 e seção "Deploy" (ambos os READMEs) | URL pública é `https://TODO-your-deploy-url`: deploy não feito | Alta |
| R2 | Seção "Screenshots" | 6 imagens apontam para `docs/delivery/screenshots/*.png`, pasta inexistente (imagens quebradas) | Média |
| R3 | Seção "AI usage declaration" | Comentário `<!-- AUTHOR: confirm … -->` ainda no texto; o último item ("What was reviewed") precisa ser confirmado pelo autor | Média |
| R4 | "Docker Compose" | "The container applies the migrations, loads the demo scenario…" é coerente com Dockerfile/compose, mas **não foi exercitado** (daemon parado) | Média |
| R5 | "Testing" | "npm test: API + web + E2E in one command" correto, mas exige banco-modelo (`db:template`), Chromium e portas 3201/5201 livres; o resultado da suíte E2E não foi reconfirmado | Baixa |
| R6 | "Tour" passo 7 | "sign in as bidder1 and open My bids (history), where the receipt link is": confere com o E2E UC16; o código do comprovante muda a cada seed (dito no texto) | — (correto) |
| R7 | "Known limitations" | "The auctioneer has no wallet screen": correto e consistente com BR-WALLET-07 🟡 | — |

## 6. Vídeos de demonstração

**Status: ⏳ em produção por outros agentes (não é contado como falha).** Reverificado ao fim da validação (2026-10-23, ~01:12):

| Arquivo | mp4 (`flows/`) | webm (`webm/`) |
|---|---|---|
| 01-auth | sim (2,2 MB) | sim (11 MB) |
| 02-showcase | sim (2,0 MB) | sim (10 MB) |
| 03-auctioneer | sim (1,8 MB) | sim (8 MB) |
| 04-wallet | sim (1,0 MB) | sim (6 MB) |
| 05-bidding | sim (1,2 MB) | sim (9,6 MB) |

- Os cinco vídeos têm especificação correspondente em `e2e/demo/0N-*.demo.spec.ts` (mais `e2e/promo/`, uma apresentação promocional ainda em gravação, e `render.sh` para a conversão).
- Os UCs marcados com nível "Vídeo" em [use-cases-and-tests](../product/use-cases-and-tests.md) são UC07, 10, 12, 13, 14, 15, 17, 18, 20, 21, 22. Pelo que existe, estão cobertos: cadastro/login (01), vitrine (02), criação/publicação de lote (03), carteira (04) e lances (05). **Ainda sem vídeo** (a confirmar quando a gravação terminar): prorrogação (UC14), encerramento/liquidação (UC15), comprovante (UC17), auditoria e adulteração (UC18), API externa fora (UC20), tempo real/reconexão (UC21) e primeiro acesso do avaliador (UC22).
- **Sem índice** (`docs/delivery/videos/README.md`), que o CLAUDE.md §6 prevê e o README referencia; a pasta `raw/` guarda artefatos temporários do Playwright.
- A pasta pesa 54 MB e não é ignorada pelo git (`raw/` e `webm/` duplicam os mp4): ver G4.

## 7. Lacunas ordenadas por gravidade

| ID | Gravidade | Lacuna | Correção recomendada | Esforço |
|---|---|---|---|---|
| G1 | **Alta** | Sem deploy público (obrigatório; `US-QA-13`; README com `TODO`) | Seguir `docs/engineering/deploy.md` (Render/Fly.io), criar widget Turnstile **Invisible**, definir `JWT_SECRET`, `AUDIT_SECRET`, `PSEUDONYM_SECRET`, `SEED_ON_BOOT=1`, `TEST_MODE=0`; preencher a URL nos dois READMEs e no tracker | M (depende das contas do autor) |
| G2 | **Alta** | Execução da suíte E2E (383) e do build Docker não confirmadas por este validador; há mudanças não commitadas em `e2e/` | Rodar `npm test -w @leiloes/e2e` numa pilha livre e `docker compose up --build` + `curl /api/health`; anexar o relatório | S |
| G3 | Média | 6 imagens quebradas no README | Gerar `docs/delivery/screenshots/{showcase,room,audit-intact,audit-tampered,receipt,wallet}.png` (Playwright) ou remover a seção | S |
| G4 | Média | Vídeos incompletos e sem índice; 54–103 MB (varia com a gravação) não ignorados | Criar `docs/delivery/videos/README.md` (índice com UC cobertos), manter só mp4, ignorar `raw/` e `webm/` ou usar Git LFS | S |
| G5 | Média | Declaração de IA com `AUTHOR` pendente | O autor confirma/edita o último item e remove o comentário | S |
| G6 | Média | Fronteiras de domínio: `audit` lê `lots/bids/receipts` e escreve `lots.chainHead`; arestas `audit→auctions`, `auctions→auth`, `realtime→security` fora da tabela do CLAUDE.md; ciclos auctions↔audit/realtime e catalog↔auctions (web) | Mínimo: atualizar a tabela do CLAUDE.md §1 e registrar N1 em architecture.md. Ideal: portas (`LotSnapshotPort`, `ActiveItemsPort`) e `audit` receber o `chainHead` por retorno em vez de escrever em `lots` | M (doc: S) |
| G7 | Média | Rastreio: 21 regras sem citação no código, 12 sem citação em teste | Adicionar comentários `BR-*` nos pontos de aplicação e `BR-*` nos títulos de teste (lista em §4) | S |
| G8 | Média | RBAC extensível sem teste no repositório; ramo `publicSignup=false` sem teste; `run-closer` só testa o formato | Incorporar os 3 testes de §3.2 em `auth.spec.ts` e um teste de fechamento real em `testing.spec.ts` | S |
| G9 | Média | Segurança de produção: nenhum bloqueio se `TEST_MODE=1` ou segredos padrão (`dev-…-change-me`) em `NODE_ENV=production`; `TEST_MODE=1` expõe `/api/test/reset` sem Turnstile | Falhar na partida em produção quando houver segredo padrão ou `TEST_MODE=1` | S |
| G10 | Baixa | BR-SEC-07: leituras com passe válido continuam com o Cloudflare fora (ADR-007) | Aceitar e reescrever a regra em requirements.md, ou invalidar o passe por TTL menor | S |
| G11 | Baixa | BR-WALLET-07: o leiloeiro não vê o extrato com o crédito recebido | Conceder `wallet.view` a `auctioneer` (DEFAULT_ROLES + migração/SQL) e ajustar menus, ou registrar a decisão em requirements.md | S |
| G12 | Baixa | BR-QA-12: chaves 2x…/3x… do Cloudflare não exercidas no E2E | Subir uma segunda API com `TURNSTILE_SECRET_KEY=3x…` num teste dedicado, ou aceitar o limite documentado | M |
| G13 | Baixa | UC26/BR-PERF: sem teste Jest e sem teste de carga real; isolamento é lógico (mesmo processo) | Teste de carga leve (k6/autocannon) em CI opcional | M |
| G14 | Baixa | D3: `bidding.service` lê `user.role === 'auctioneer'` (CLAUDE.md: "nunca checar nome de papel") | Escolher o código de erro por permissão (`lot.create` sem `bid.place`) | S |
| G15 | Baixa | Regra 0.1 sem exceção para testes que afirmam texto pt-BR; prefixo `leiloes` em pacote/banco | Documentar a exceção no CLAUDE.md | S |
| G16 | Baixa | Documentação desatualizada: CLAUDE.md (`auctions:viewerStatus`), `e2e/README.md` (`/register`, `auth-register-*`), `testing.md` (linhas "E2E: 2 + 1 demo" e "web unit: n/a"), `selectors.ts` (domínios `ui`/`layout`) | Corrigir os textos (itens da §8) | S |
| G17 | Baixa | Código: lógica de ranking duplicada em `lots-read.service.ts` e `viewer-standing.ts`; `SectionHeader` sem uso; `useTurnstileStatus` sem uso; `domain/` vazio em `auctions` e `auth`; `packages/shared` sem testes próprios; `lib/turnstile.ts` e `lib/socket.ts` sem teste unitário | Consolidar/remover; adicionar testes unitários | S–M |

### 7.1 Estado das correções (aplicadas depois deste relatório)

| ID | Estado | O que mudou |
|---|---|---|
| G6, G7 | Rastreio corrigido (G7) / fronteiras documentadas (G6) | Citações `BR-*` adicionadas no código e nos títulos de teste; `apps/api/test/traceability.spec.ts` impõe as 99 regras. CLAUDE.md §1 lista as arestas reais (`audit→auctions`, `auctions→auth`, `realtime→security`) e os dois ciclos conhecidos; architecture.md ganhou D7 (escrita de `lots.chainHead` pela auditoria) |
| G8 | Corrigido | 4 testes de RBAC por dados em `auth.spec.ts`; fechamento real por `/api/test/run-closer` em `testing.spec.ts` |
| G9 | Corrigido | `assertSafeConfig()` (config.ts, chamado em `bootstrap()`), `config.spec.ts`, deploy.md, `.env.example`; o compose exige os três segredos (`${VAR:?…}`) |
| G10, G11 | Decisão registrada | requirements.md; architecture.md D5 (BR-SEC-07) e D6 (BR-WALLET-07/08); BR-WALLET-07 ✅, BR-SEC-07 🟡 |
| G14 | Corrigido | `BiddingService` escolhe `BID_AUCTIONEER_NOT_ALLOWED` por permissão (`lot.create` sem `bid.place`); D3 resolvido |
| G15, G16 | Corrigido | CLAUDE.md, e2e/README.md, selectors.ts, testing.md e declaração de IA dos READMEs |
| G17 | Corrigido, com exceções | Ranking do espectador consolidado em `auctions/application/viewer-standing.ts` (testado); `domain/` vazias de `auctions` e `auth` removidas; testes novos em `packages/shared` (38), `lib/turnstile.ts` (15) e `lib/socket.ts` (10). `SectionHeader` mantido (documentado em ui-kit.md e testado); `useTurnstileStatus` mantido (desvio documentado) |
| N8 | Parcial | `.gitignore` ignora `docs/delivery/videos/raw`, `e2e/test-results`, `e2e/playwright-report` e temporários; os vídeos não foram apagados |
| G1–G5, G12, G13 | Em aberto / fora deste lote | deploy público, execução E2E/Docker, screenshots, índice de vídeos, chaves 2x/3x no E2E e teste de carga |

## 8. Desvios conhecidos

### 8.1 Já documentados (verificados: continuam verdadeiros)

| # | Desvio | Onde está documentado |
|---|---|---|
| 1 | D1: ciclos auctions ↔ audit / realtime no nível de domínio | architecture.md |
| 2 | D2: `catalog` lê `lots` para `inActiveLot` | architecture.md |
| 3 | D3: `bidding.service` lê o nome do papel `auctioneer` para escolher o código de erro | architecture.md, rbac.md |
| 4 | D4: `POST /lots/:id/bids` usa `@RequireLogin` e a permissão é conferida no serviço | architecture.md |
| 5 | `useTurnstileStatus()` exportado e sem consumidor | web-architecture.md §10 (confirmado por grep) |
| 6 | Ciclo `catalog ↔ auctions` no front (via `index.ts`) | web-architecture.md §10 |
| 7 | `ErrorBoundary` montado uma vez e remontado por caminho (não por rota) | web-architecture.md §10 |
| 8 | `e2e/README.md` cita `/register` e `auth-register-*` | web-architecture.md §10, frontend-testing.md §5 (confirmado, linha 40) |
| 9 | `selectors.ts` declara domínios `ui`/`layout` e ids que não seguem `<domínio>-<elemento>` | frontend-testing.md §5 |
| 10 | CLAUDE.md cita `auctions:viewerStatus.LEADING`; a chave real é `common:viewerStatus.LEADING` | frontend-testing.md §5, i18n.md §11 (confirmado) |
| 11 | `index.html` repete os dois idiomas num script inline | i18n.md §11 |
| + | Leituras com passe válido sobrevivem ao Cloudflare fora (BR-SEC-07) | ADR-007, security-turnstile.md |
| + | Ramo `publicSignup=false` sem teste; `run-closer` só testa o formato | testing.md |

### 8.2 Novos, encontrados nesta validação

| # | Desvio |
|---|---|
| N1 | `audit` acessa diretamente `lots`, `bids` e `receipts` e **escreve** `lots.chainHead` (`audit.service.ts:47,74,76`); só a leitura via modelo de leitura é prevista pelo CLAUDE.md §1 |
| N2 | A tabela de dependências do CLAUDE.md §1 não lista `audit→auctions`, `auctions→auth`, `realtime→security` |
| N3 | BR-SEC-07 e BR-WALLET-07 atendidas só em parte (G10, G11); BR-SEC-07 consta nos ADRs mas não na lista de desvios do architecture.md |
| N4 | `domain/` e `infrastructure/` vazios em `auctions` e `auth` (só `.gitkeep`); `web/domains/catalog/testItems.ts` fora das camadas |
| N5 | 3 imports profundos entre domínios do web (todos em testes/kit): `catalog/pages/ItemSearchPage.test.tsx`, `auctions/api/lotCreateValidation.test.ts`, `auctions/api/lotCreateTestKit.ts` |
| N6 | `shared/layout` e `shared/lib/socket.ts` dependem de `domains/auth` e `domains/payments` (via `index.ts`) |
| N7 | `testing.md` ainda descreve o E2E e o Vitest como "a chegar"; a suíte atual tem 383 e 454 testes |
| N8 | `docs/delivery/videos` (54–103 MB) não é ignorado pelo git |
| N9 | Sem bloqueio de configuração insegura em produção (G9) |

## 9. Completude da documentação

- **Existem** todos os documentos citados no CLAUDE.md §6: `docs/product` (vision, requirements, requirements-index, user-stories, flows, use-cases-and-tests, glossary, README), `docs/engineering` (architecture, api-contract, api-reference, domains, rbac, i18n, realtime, security-turnstile, audit-integrity, bidding-and-settlement, testing, frontend-testing, web-architecture, ui-kit, deploy, 12 ADRs, README) e `docs/delivery` (progress-tracker, esta matriz e este relatório).
- **Faltam:** índice de vídeos (`docs/delivery/videos/README.md`) e as imagens do README (`docs/delivery/screenshots/`).
- **Links quebrados (13):** 12 imagens (`docs/delivery/screenshots/*.png`, 6 em cada README) e `docs/product/README.md:86 -> arquivo.md` (exemplo em prosa, inofensivo). 0 âncoras quebradas; 0 caminhos citados que não existam.
- **Contagens citadas nos docs de produto conferem com o código:** 99 regras em 13 grupos, 140 histórias, 25 códigos de erro, constantes de `RULES` iguais às da tabela de requirements-index §3.
- **Desatualizados:** ver G16.


## Final run (after the hardening pass)

| Check | Result |
|---|---|
| `npm run test:shared` | 38 passed |
| `npm run test:api` (Jest + SWC) | 334 passed, 1 skipped (live Scryfall contract test, `RUN_LIVE=1`) |
| `npm run test:web` (Vitest) | 479 passed |
| Playwright E2E, official stack (`npm test -w @leiloes/e2e`) | 383 tests, all passing; one flaky pagination assertion was made race-proof and rerun twice (22/22) |
| `npm run build` | passes |
| Demo videos | 10 flow videos + 1 presentation video produced and frame-checked |
| Still open | public deploy (needs the owner's hosting account), `docker compose up --build` (Docker daemon was stopped), Cloudflare `2x`/`3x` keys in E2E (G12), load test (G13) |
