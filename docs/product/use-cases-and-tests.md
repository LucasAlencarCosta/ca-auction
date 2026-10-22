# Casos de uso e plano de testes

> Mapeia **UC01–UC27** para features, domínios, regras `BR-*`, histórias e níveis de teste planejados. As colunas **Resultado**, **Evidência** e **Validado em** ficam vazias e serão preenchidas pela etapa de validação (veja [progress-tracker](../delivery/progress-tracker.md)). Descrição normativa dos casos de uso: [requirements.md](requirements.md) §5.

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
| **UC01** | Cadastro | F01 | auth | `BR-USER-01`, `BR-USER-02`, `BR-RBAC-04` | `US-AUTH-01`, `US-AUTH-02`, `US-AUTH-03`, `US-QA-03` | Jest, Vitest, Playwright | | | |
| **UC02** | Login, logout e sessão | F01 | auth | `BR-USER-03`, `BR-USER-04`, `BR-SEC-09` | `US-AUTH-04`, `US-AUTH-05`, `US-AUTH-06`, `US-AUTH-07`, `US-AUTH-12`, `US-SEC-09` | Jest, Playwright | | | |
| **UC03** | Acesso por papel | F01 | auth | `BR-USER-01`, `BR-USER-03`, `BR-RBAC-01`, `BR-RBAC-02`, `BR-RBAC-03`, `BR-RBAC-05`, `BR-RBAC-06`, `BR-RBAC-07`, `BR-RBAC-08` | `US-AUTH-03`, `US-AUTH-08`, `US-AUTH-09`, `US-AUTH-10`, `US-AUTH-11`, `US-BID-05` | Jest, Vitest, Playwright | | | |
| **UC04** | Depositar | F02 | payments | `BR-WALLET-02`, `BR-WALLET-07` | `US-WAL-02`, `US-WAL-03`, `US-WAL-09` | Jest, Playwright | | | |
| **UC05** | Carteira e extrato | F02 | payments | `BR-WALLET-01`, `BR-WALLET-03`, `BR-WALLET-04`, `BR-WALLET-07`, `BR-SETTLE-01` | `US-WAL-01`, `US-WAL-02`, `US-WAL-04`, `US-WAL-05`, `US-WAL-08`, `US-RT-05` | Jest, Playwright | | | |
| **UC06** | Buscar itens | F03 | catalog | `BR-EXT-01`, `BR-EXT-03`, `BR-EXT-04`, `BR-EXT-05`, `BR-LOT-10` | `US-CAT-01`, `US-CAT-02`, `US-CAT-03`, `US-CAT-04`, `US-CAT-05`, `US-CAT-06`, `US-QA-05` | Jest, Vitest, Playwright | | | |
| **UC07** | Criar lote | F04 | auctions, catalog | `BR-LOT-01`, `BR-LOT-02`, `BR-LOT-03`, `BR-LOT-04`, `BR-LOT-09`, `BR-LOT-10`, `BR-EXT-02`, `BR-EXT-03` | `US-CAT-06`, `US-CAT-09`, `US-CAT-10`, `US-LOT-01`, `US-LOT-02`, `US-LOT-03`, `US-LOT-04`, `US-LOT-05`, `US-LOT-06`, `US-I18N-04` | Jest, Vitest, Playwright, Vídeo | | | |
| **UC08** | Cancelar lote | F04 | auctions | `BR-LOT-06`, `BR-LOT-07`, `BR-LOT-08`, `BR-LOT-11` | `US-LOT-08`, `US-LOT-09`, `US-LOT-10`, `US-LOT-11`, `US-LOT-12` | Jest, Playwright | | | |
| **UC09** | Meus lotes, resultados e total recebido | F04, F08 | auctions, payments | `BR-SETTLE-07`, `BR-WALLET-08`, `BR-SETTLE-05` | `US-LOT-13`, `US-SET-12` | Jest, Playwright | | | |
| **UC10** | Vitrine | F05 | auctions | `BR-LOT-05`, `BR-LOT-06`, `BR-PERF-04`, `BR-TIME-05` | `US-LOT-07`, `US-LOT-12`, `US-LOT-14`, `US-LOT-15`, `US-LOT-16`, `US-LOT-17`, `US-RT-10` | Jest, Vitest, Playwright, Vídeo | | | |
| **UC11** | Sala como visitante | F07 | auctions, realtime | `BR-BID-05`, `BR-PERF-01`, `BR-PERF-03`, `BR-USER-03` | `US-AUTH-12`, `US-BID-05`, `US-RT-01`, `US-RT-03` | Playwright | | | |
| **UC12** | Dar lance | F06 | auctions, payments | `BR-BID-01`, `BR-BID-02`, `BR-BID-03`, `BR-BID-04`, `BR-BID-05`, `BR-BID-06`, `BR-BID-07`, `BR-BID-08`, `BR-BID-09`, `BR-BID-10`, `BR-WALLET-05`, `BR-WALLET-06` | `US-WAL-06`, `US-WAL-07`, `US-BID-01`, `US-BID-02`, `US-BID-03`, `US-BID-04`, `US-BID-05`, `US-BID-06`, `US-BID-07`, `US-BID-08`, `US-BID-09`, `US-BID-10`, `US-BID-11`, `US-BID-12`, `US-BID-13`, `US-BID-19`, `US-I18N-03`, `US-QA-07`, `US-QA-16` | Jest, Playwright, Vídeo | | | |
| **UC13** | Liderar e ser superado | F06, F07 | auctions, payments, realtime | `BR-BID-11`, `BR-WALLET-03`, `BR-WALLET-04`, `BR-WALLET-06`, `BR-PRIV-03` | `US-WAL-04`, `US-WAL-05`, `US-WAL-07`, `US-BID-03`, `US-BID-04`, `US-BID-11`, `US-BID-14`, `US-RT-02`, `US-RT-04`, `US-RT-05`, `US-AUD-15` | Jest, Playwright, Vídeo | | | |
| **UC14** | Prorrogação | F06 | auctions | `BR-TIME-01`, `BR-TIME-02`, `BR-TIME-03`, `BR-TIME-04`, `BR-BID-01`, `BR-AUD-07` | `US-BID-07`, `US-BID-15`, `US-BID-16`, `US-BID-17`, `US-BID-18`, `US-SET-05`, `US-AUD-08`, `US-QA-04`, `US-QA-16` | Jest, Playwright, Vídeo | | | |
| **UC15** | Encerramento e liquidação | F08 | auctions, payments | `BR-SETTLE-01`, `BR-SETTLE-02`, `BR-SETTLE-03`, `BR-SETTLE-04`, `BR-SETTLE-05`, `BR-TIME-05`, `BR-LOT-05` | `US-LOT-07`, `US-RT-10`, `US-SET-01`, `US-SET-02`, `US-SET-03`, `US-SET-04`, `US-SET-05`, `US-SET-06`, `US-SET-11`, `US-QA-04` | Jest, Playwright, Vídeo | | | |
| **UC16** | Meus arremates | F09 | auctions | `BR-BID-11`, `BR-SETTLE-06` | `US-SET-10`, `US-SET-11` | Jest, Playwright | | | |
| **UC17** | Comprovante | F09 | auctions, audit | `BR-SETTLE-06`, `BR-PRIV-01`, `BR-PRIV-04`, `BR-AUD-04`, `BR-EXT-02`, `BR-EXT-04` | `US-CAT-07`, `US-CAT-08`, `US-SET-06`, `US-SET-07`, `US-SET-08`, `US-SET-09`, `US-AUD-12`, `US-AUD-13`, `US-AUD-16` | Jest, Playwright, Vídeo | | | |
| **UC18** | Auditoria | F10 | audit | `BR-AUD-01`, `BR-AUD-02`, `BR-AUD-03`, `BR-AUD-04`, `BR-AUD-05`, `BR-AUD-06`, `BR-AUD-07`, `BR-AUD-08`, `BR-QA-10` | `US-BID-13`, `US-AUD-01`, `US-AUD-02`, `US-AUD-03`, `US-AUD-04`, `US-AUD-05`, `US-AUD-06`, `US-AUD-07`, `US-AUD-08`, `US-AUD-09`, `US-AUD-10`, `US-AUD-11`, `US-AUD-12`, `US-AUD-13`, `US-QA-08`, `US-QA-16` | Jest, Playwright, Vídeo | | | |
| **UC19** | Privacidade | F07, F09, F10 | audit, auctions | `BR-PRIV-01`, `BR-PRIV-02`, `BR-PRIV-03`, `BR-PRIV-04` | `US-AUD-13`, `US-AUD-14`, `US-AUD-15`, `US-AUD-16`, `US-I18N-05` | Jest, Playwright | | | |
| **UC20** | Resiliência à API externa | F03 | catalog, auctions, audit | `BR-EXT-02`, `BR-EXT-03`, `BR-EXT-04`, `BR-AUD-08` | `US-CAT-04`, `US-CAT-08`, `US-CAT-09`, `US-CAT-10`, `US-SET-09`, `US-AUD-09`, `US-QA-05` | Jest, Playwright, Vídeo | | | |
| **UC21** | Tempo real e reconexão | F07 | realtime, auctions | `BR-PERF-03`, `BR-TIME-04` | `US-RT-02`, `US-RT-06`, `US-RT-07`, `US-RT-10`, `US-QA-07` | Playwright, Vídeo | | | |
| **UC22** | Primeiro acesso do avaliador | F11 | testing, auth | — | `US-AUD-10`, `US-QA-11`, `US-QA-12`, `US-QA-13`, `US-QA-14`, `US-QA-17` | Playwright, Vídeo | | | |
| **UC23** | Tentar cancelar lote com lances | F04 | auctions | `BR-LOT-07`, `BR-LOT-08` | `US-LOT-09` | Jest, Playwright | | | |
| **UC24** | Busca e filtro (opcional O1) | F05 | auctions | `BR-LOT-05` | `US-LOT-18` | Jest, Playwright | | | |
| **UC25** | Tema claro e escuro (opcional O5) | F05, F07 | web (shared) | — | `US-QA-18` | Vitest, Playwright | | | |
| **UC26** | Visitantes não afetam licitantes | F07 | realtime, auctions | `BR-PERF-01`, `BR-PERF-02`, `BR-PERF-05`, `BR-PERF-06` | `US-RT-03`, `US-RT-08`, `US-RT-09`, `US-QA-07` | Jest, Playwright | | | |
| **UC27** | Turnstile | F13 | security | `BR-SEC-01`, `BR-SEC-02`, `BR-SEC-03`, `BR-SEC-04`, `BR-SEC-05`, `BR-SEC-06`, `BR-SEC-07`, `BR-SEC-08`, `BR-SEC-09`, `BR-QA-12` | `US-SEC-01`, `US-SEC-02`, `US-SEC-03`, `US-SEC-04`, `US-SEC-05`, `US-SEC-06`, `US-SEC-07`, `US-SEC-08`, `US-SEC-09`, `US-QA-03`, `US-QA-10` | Jest, Vitest, Playwright | | | |

## 2. Cenários por caso de uso

Cada cenário vira (pelo menos) um teste. Marque a caixa quando houver evidência automatizada.

### UC01 — Cadastro

Níveis: Jest, Vitest, Playwright · Features: F01

- [ ] Cadastro como licitante
- [ ] Cadastro como leiloeiro
- [ ] E-mail duplicado (`EMAIL_ALREADY_REGISTERED`)
- [ ] Senha curta (`VALIDATION_FAILED`)
- [ ] Campos vazios (`VALIDATION_FAILED`)

### UC02 — Login, logout e sessão

Níveis: Jest, Playwright · Features: F01

- [ ] Login válido
- [ ] Credenciais inválidas (`INVALID_CREDENTIALS`)
- [ ] Logout
- [ ] Sessão mantida após recarregar
- [ ] Ausência de recuperação de senha

### UC03 — Acesso por papel

Níveis: Jest, Vitest, Playwright · Features: F01

- [ ] Visitante em área restrita vai ao login
- [ ] Licitante não acessa o painel
- [ ] Leiloeiro não acessa a carteira nem dá lance
- [ ] Menus conforme permissões
- [ ] Servidor confere de novo (`FORBIDDEN` / `AUTH_REQUIRED`)
- [ ] Novo papel como dado

### UC04 — Depositar

Níveis: Jest, Playwright · Features: F02

- [ ] Depósito válido
- [ ] Depósito zero
- [ ] Depósito negativo
- [ ] Mais de 2 casas decimais
- [ ] Reenvio idempotente

### UC05 — Carteira e extrato

Níveis: Jest, Playwright · Features: F02

- [ ] Saldos após depositar (500/0/500)
- [ ] Após liderar com 200 (500/200/300)
- [ ] Após ser superado (500/0/500)
- [ ] Após arrematar 200 (total 300)
- [ ] Extrato paginado

### UC06 — Buscar itens

Níveis: Jest, Vitest, Playwright · Features: F03

- [ ] Resultados normalizados
- [ ] Resultado vazio
- [ ] API fora (`SEARCH_UNAVAILABLE` + recentes)
- [ ] Limite (`SEARCH_RATE_LIMITED`)
- [ ] Item sem imagem
- [ ] Item sem título
- [ ] Item "Em leilão"
- [ ] Busca com pausa de digitação e cache

### UC07 — Criar lote

Níveis: Jest, Vitest, Playwright, Vídeo · Features: F04

- [ ] Lote agendado
- [ ] Lote começando agora
- [ ] Fim anterior ao início
- [ ] Valores zero
- [ ] Início no passado
- [ ] Duração < 5 min
- [ ] Item já em lote ativo (`LOT_ITEM_ALREADY_AUCTIONED`)
- [ ] Item some (`ITEM_UNAVAILABLE`)
- [ ] Revisão com aviso de não edição
- [ ] Início que passa durante o preenchimento

### UC08 — Cancelar lote

Níveis: Jest, Playwright · Features: F04

- [ ] Cancelar sem lances
- [ ] Com lances (`LOT_CANCEL_HAS_BIDS`)
- [ ] De outro leiloeiro (`LOT_NOT_OWNED`)
- [ ] Encerrado (`LOT_CANCEL_ENDED`)
- [ ] Sai da vitrine
- [ ] Link direto mostra "lote cancelado"
- [ ] Cancelamento × primeiro lance simultâneos

### UC09 — Meus lotes, resultados e total recebido

Níveis: Jest, Playwright · Features: F04, F08

- [ ] Lista por estado
- [ ] Resultado por lote encerrado
- [ ] Total recebido
- [ ] Painel vazio

### UC10 — Vitrine

Níveis: Jest, Vitest, Playwright, Vídeo · Features: F05

- [ ] Abas e ordens
- [ ] Cancelado oculto
- [ ] Lote muda de aba sozinho
- [ ] Valores atualizam
- [ ] Estados vazios
- [ ] Paginação
- [ ] Contagens por aba

### UC11 — Sala como visitante

Níveis: Playwright · Features: F07

- [ ] Leitura da sala sem login
- [ ] Tentar dar lance leva ao login
- [ ] Volta ao lote com o valor preservado
- [ ] Atualização periódica de 5 s

### UC12 — Dar lance

Níveis: Jest, Playwright, Vídeo · Features: F06

- [ ] Lance aceito
- [ ] Valor inválido (`BID_INVALID_AMOUNT`)
- [ ] Lote não iniciado (`BID_LOT_NOT_STARTED`)
- [ ] Lote encerrado (`BID_LOT_ENDED`)
- [ ] Lote cancelado (`BID_LOT_CANCELLED`)
- [ ] Já ganhando (`BID_ALREADY_LEADING`)
- [ ] Abaixo do mínimo (`BID_BELOW_MINIMUM`)
- [ ] Saldo insuficiente (`BID_INSUFFICIENT_BALANCE`)
- [ ] Leiloeiro (`BID_AUCTIONEER_NOT_ALLOWED`)
- [ ] Visitante (`AUTH_REQUIRED`)
- [ ] Duplo clique
- [ ] Lances simultâneos

### UC13 — Liderar e ser superado

Níveis: Jest, Playwright, Vídeo · Features: F06, F07

- [ ] Indicador "ganhando" e colocação
- [ ] Indicador "superado"
- [ ] Comprometido e liberado
- [ ] Dois lotes sem estourar o saldo

### UC14 — Prorrogação

Níveis: Jest, Playwright, Vídeo · Features: F06

- [ ] Lance na janela prorroga +2 min
- [ ] Lance fora da janela não prorroga
- [ ] Várias prorrogações até 10 min
- [ ] Depois do limite o fim fica fixo
- [ ] Aviso na sala
- [ ] Lance no instante do fim recusado

### UC15 — Encerramento e liquidação

Níveis: Jest, Playwright, Vídeo · Features: F08

- [ ] Com vencedor
- [ ] Sem lances
- [ ] Lote prorrogado
- [ ] Sem ninguém conectado
- [ ] Sem liquidar duas vezes

### UC16 — Meus arremates

Níveis: Jest, Playwright · Features: F09

- [ ] Aba Participando (ganhando/superado)
- [ ] Aba Histórico (vencido/perdido)
- [ ] Listas vazias
- [ ] Copiar link do comprovante

### UC17 — Comprovante

Níveis: Jest, Playwright, Vídeo · Features: F09

- [ ] Copiar link
- [ ] Abrir em janela anônima
- [ ] Sem dados pessoais
- [ ] Código inexistente (`RECEIPT_NOT_FOUND`)
- [ ] Com a API externa fora

### UC18 — Auditoria

Níveis: Jest, Playwright, Vídeo · Features: F10

- [ ] Histórico íntegro
- [ ] Valor adulterado
- [ ] Autor adulterado
- [ ] Horário adulterado
- [ ] Lance do meio removido
- [ ] Último lance removido
- [ ] Lance inserido
- [ ] Ordem trocada
- [ ] Ponto da quebra
- [ ] Sem login
- [ ] Lote ao vivo

### UC19 — Privacidade

Níveis: Jest, Playwright · Features: F07, F09, F10

- [ ] Pseudônimo estável dentro do lote
- [ ] Pseudônimo diferente entre lotes
- [ ] "Você" na sala
- [ ] Sem nome ou e-mail em páginas públicas

### UC20 — Resiliência à API externa

Níveis: Jest, Playwright, Vídeo · Features: F03

- [ ] Vitrine, sala, carteira, auditoria e comprovante funcionam com a API fora
- [ ] Busca avisa e oferece itens já consultados
- [ ] Imagem com alternativa
- [ ] Item some na origem

### UC21 — Tempo real e reconexão

Níveis: Playwright, Vídeo · Features: F07

- [ ] Dois usuários veem o lance em até 2 s
- [ ] Queda mostra "Reconectando"
- [ ] Lance desativado durante a queda
- [ ] Ressincroniza ao voltar

### UC22 — Primeiro acesso do avaliador

Níveis: Playwright, Vídeo · Features: F11

- [ ] Entrar com os usuários do README
- [ ] Ver lotes do seed
- [ ] Percorrer o roteiro de avaliação

### UC23 — Tentar cancelar lote com lances

Níveis: Jest, Playwright · Features: F04

- [ ] Ação desativada no painel com a razão
- [ ] Recusa na API (`LOT_CANCEL_HAS_BIDS`)
- [ ] Lance entra com o modal aberto

### UC24 — Busca e filtro (opcional O1)

Níveis: Jest, Playwright · Features: F05

- [ ] Busca por texto
- [ ] Filtro por preço
- [ ] Filtro por tempo restante
- [ ] Sem resultado

### UC25 — Tema claro e escuro (opcional O5)

Níveis: Vitest, Playwright · Features: F05, F07

- [ ] Alternar tema
- [ ] Persistência da escolha
- [ ] Contrastes dos indicadores

### UC26 — Visitantes não afetam licitantes

Níveis: Jest, Playwright · Features: F07

- [ ] Carga de visitantes não atrasa lances
- [ ] Leitura pública falhando não derruba lances
- [ ] Auditoria e comprovante não competem com lances

### UC27 — Turnstile

Níveis: Jest, Vitest, Playwright · Features: F13

- [ ] Verificação passa
- [ ] Verificação falha (`TURNSTILE_FAILED` e tela de falha)
- [ ] Token reutilizado
- [ ] Rotas públicas também protegidas
- [ ] Renovação automática
- [ ] Sala aberta por mais de 5 min
- [ ] Cloudflare indisponível

## 3. Resumo por nível de teste

| Nível | Nº de UCs | UCs |
|---|---|---|
| Jest | 23 | UC01, UC02, UC03, UC04, UC05, UC06, UC07, UC08, UC09, UC10, UC12, UC13, UC14, UC15, UC16, UC17, UC18, UC19, UC20, UC23, UC24, UC26, UC27 |
| Vitest | 7 | UC01, UC03, UC06, UC07, UC10, UC25, UC27 |
| Playwright | 27 | UC01, UC02, UC03, UC04, UC05, UC06, UC07, UC08, UC09, UC10, UC11, UC12, UC13, UC14, UC15, UC16, UC17, UC18, UC19, UC20, UC21, UC22, UC23, UC24, UC25, UC26, UC27 |
| Vídeo | 11 | UC07, UC10, UC12, UC13, UC14, UC15, UC17, UC18, UC20, UC21, UC22 |

UC22 (primeiro acesso do avaliador), UC24 (busca e filtro) e UC25 (tema claro e escuro) dependem de itens opcionais ou de entrega: UC24 só se O1 for implementado, UC25 só se O5 for implementado.
