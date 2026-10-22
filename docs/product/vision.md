# Visão do produto — Casa Áurea Leilões

> Casa de leilões online de **itens colecionáveis** (cartas de Magic: The Gathering, via API pública Scryfall). Este documento descreve o problema, os objetivos, as personas, o escopo e os critérios de sucesso. Os detalhes normativos estão em [requirements.md](requirements.md); as histórias em [user-stories.md](user-stories.md); os fluxos em [flows.md](flows.md).

## 1. Problema

Leilões online costumam falhar em três pontos que esta casa de leilões quer resolver:

1. **Desconfiança no histórico de lances.** Quem participa não tem como saber se lances foram apagados, alterados ou inseridos depois. Sem prova, o leilão perde credibilidade.
2. **Disputas injustas no último segundo.** Lances de última hora ("sniping") encerram o leilão antes que os outros reajam. Falta uma regra clara de prorrogação.
3. **Saldo e lances inconsistentes.** Sem controle de saldo comprometido, uma pessoa dá lances que não pode pagar, ou dois lances simultâneos geram resultados ambíguos.

Há ainda um problema técnico a evitar: depender de uma API externa de itens para tudo. Se a API sair do ar, vitrine, salas, auditoria e comprovantes não podem parar.

## 2. Objetivos

| # | Objetivo | Como é medido |
|---|---|---|
| G1 | Permitir que um leiloeiro publique lotes a partir de itens de uma API pública, com lance inicial, incremento mínimo, início e fim | UC06, UC07, F03, F04 |
| G2 | Permitir que licitantes depositem saldo simulado, acompanhem lotes ao vivo e deem lances com regras claras e recusas explicadas | UC04, UC05, UC12, UC13, F02, F06, F07 |
| G3 | Garantir justiça no fechamento com prorrogação automática limitada | UC14, UC15, `BR-TIME-01`, `BR-TIME-02` |
| G4 | Liquidar o arremate (débito do vencedor, crédito ao leiloeiro) e emitir comprovante compartilhável | UC15, UC16, UC17, F08, F09 |
| G5 | Permitir que **qualquer pessoa**, sem login, audite o histórico de um lote e detecte adulteração | UC18, F10 |
| G6 | Proteger a privacidade: nenhum dado pessoal em auditoria e comprovante | UC19, `BR-PRIV-01` |
| G7 | Manter o produto funcionando quando a API externa falha | UC20, `BR-EXT-02` |
| G8 | Isolar visitantes (só leem) de licitantes (escrevem) para que a carga de um não derrube o outro | UC26, `BR-PERF-01` |
| G9 | Proteger todas as rotas contra bots sem atrapalhar usuários (Turnstile invisível) | UC27, F13 |
| G10 | Entregar com dados de demonstração, deploy público, README e testes automatizados | F11, F12 |

## 3. Personas

### 3.1 Visitante (sem login)
- **Quem é:** curioso, comprador em potencial ou pessoa que recebeu um link de comprovante.
- **Quer:** ver a vitrine, abrir uma sala, acompanhar o lance atual, auditar um lote e conferir um comprovante, tudo sem criar conta.
- **Dores:** ser obrigado a se cadastrar antes de ver qualquer coisa; não confiar no resultado.
- **Limites:** só lê. O login é pedido **apenas** quando tenta dar um lance, e o valor digitado é preservado (`BR-BID-05`).
- **Histórias típicas:** `US-LOT-14`, `US-RT-03`, `US-AUD-01`, `US-SET-07`, `US-AUTH-12`.

### 3.2 Licitante (papel `bidder`)
- **Quem é:** pessoa que compra itens colecionáveis em leilão.
- **Quer:** depositar saldo, dar lances rápidos, saber se está ganhando ou foi superado, ver o saldo disponível e receber o comprovante quando vence.
- **Dores:** perder por não saber que foi superado, comprometer saldo sem perceber, lance recusado sem explicação.
- **Permissões:** `bid.place`, `wallet.view`, `wallet.deposit`, `bids.view_own`.
- **Histórias típicas:** `US-WAL-01` a `US-WAL-09`, `US-BID-01` a `US-BID-14`, `US-RT-02`, `US-RT-04`, `US-SET-10`.

### 3.3 Leiloeiro (papel `auctioneer`)
- **Quem é:** pessoa ou casa que vende itens colecionáveis.
- **Quer:** buscar um item na API, definir as condições, publicar (agora ou agendado), acompanhar resultados e o total recebido.
- **Dores:** itens duplicados em dois leilões, dados do item mudando depois de publicado, cancelamentos que prejudicam licitantes.
- **Permissões:** `lot.create`, `lot.cancel`, `lot.view_own`, `catalog.search`. **Não** dá lances.
- **Histórias típicas:** `US-CAT-01` a `US-CAT-06`, `US-LOT-01` a `US-LOT-13`, `US-SET-12`.

### 3.4 Avaliador (equipe do desafio)
- **Quem é:** pessoa que avalia o teste técnico. Não é um papel do sistema: usa contas de visitante, licitante e leiloeiro do seed.
- **Quer:** entrar com usuários prontos, percorrer um roteiro, ver os dados de demonstração, rodar os testes, entender as decisões e **tentar adulterar** o histórico para ver a detecção.
- **Dores:** configurar ambiente, falta de dados, regras ambíguas sem explicação.
- **Histórias típicas:** `US-QA-01` a `US-QA-19`, `US-AUD-10`, `US-AUD-03`.

## 4. Escopo

### 4.1 Dentro do escopo

| Área | Itens |
|---|---|
| Contas e acesso | Cadastro com papel público, login/logout, sessão, controle por permissões extensível (F01) |
| Carteira | Saldo total, comprometido e disponível, depósito simulado, extrato (F02) |
| Catálogo | Busca na API Scryfall, cache dos itens consultados, estados de erro, "Em leilão" (F03) |
| Lotes | Criar (agora ou agendado), revisão, cancelar sem lances, painel do leiloeiro (F04) |
| Vitrine | Ao vivo, Agendados e Encerrados, paginação, atualização periódica (F05) |
| Lances | Regras completas, ordem de verificação, simultaneidade, idempotência, prorrogação com teto (F06) |
| Sala ao vivo | Tempo real por socket para logados, consulta periódica para visitantes, reconexão (F07) |
| Encerramento | Fechamento automático, liquidação única, comprovante (F08, F09) |
| Auditoria | Cadeia de hashes com HMAC, selo recalculado, ponto da quebra, página pública (F10) |
| Segurança | Cloudflare Turnstile invisível em todas as rotas (F13) |
| Internacionalização | Interface em inglês e português (pt-BR), código e API em inglês |
| Entrega e qualidade | Seed, deploy público, README, declaração de uso de IA, testes Jest/Vitest/Playwright, vídeos de demonstração (F11, F12) |
| Opcionais | O1 busca/filtro na vitrine, O3 Docker Compose, O5 modo escuro |

### 4.2 Fora do escopo

| Item | Motivo |
|---|---|
| Nota fiscal, pagamento real, gateway | Dinheiro é simulado |
| Revenda entre usuários | Fora do enunciado |
| App nativo | Apenas web responsiva |
| Recuperação de senha | Decisão do enunciado (`BR-USER-04`) |
| Cancelar lote **com** lances e estornar (opcional O2) | Descartado: lote com lances não pode ser cancelado (`BR-LOT-08`) |
| Editar lote publicado | Sem rascunho nem edição (`BR-LOT-09`) |
| Comissão sobre o arremate | O leiloeiro recebe 100% (`BR-SETTLE-05`) |
| Tela administrativa de papéis e permissões | Criados por dados iniciais ou script (`BR-RBAC-08`) |
| Moedas diferentes de BRL | Todos os valores em centavos de BRL |

## 5. Decisões de produto já tomadas

| Decisão | Efeito | Regras |
|---|---|---|
| Tema de colecionáveis (cartas Scryfall) | Itens vêm da API pública escolhida; dados copiados para o lote | `BR-EXT-01`, `BR-LOT-01` |
| Prorrogação = fim vigente + 2 min, teto de 10 min | Até 5 prorrogações; depois o fim não muda | `BR-TIME-01`, `BR-TIME-02` |
| Cancelar só sem lances (estorno descartado) | Mais simples e justo com quem já comprometeu saldo | `BR-LOT-07`, `BR-LOT-08` |
| Login só ao dar lance | Visitante explora livremente | `BR-BID-05` |
| Tempo real por socket para logados, consulta de 5 s para visitantes | Isola a carga de leitura da de escrita | `BR-PERF-01`, `BR-PERF-03` |
| Permissões como dados | Novos papéis sem alterar as ações | `BR-RBAC-01`, `BR-RBAC-03` |
| Turnstile invisível em todas as rotas | Token de uso único para escrita, passe de leitura para GET e socket | `BR-SEC-01` a `BR-SEC-09` |
| Interface bilíngue (en e pt-BR) | Código e API em inglês | CLAUDE.md regras 1 e 2 |
| Arquitetura orientada a domínios | `auth`, `payments`, `catalog`, `audit`, `auctions`, `security`, `realtime`, `testing` | CLAUDE.md §1 |
| Auditoria por cadeia de hashes com HMAC e `chainHead` | Detecta alteração, remoção (inclusive do último) e inserção | `BR-AUD-03`, `BR-AUD-04` |

## 6. Do enunciado do desafio às features

| Pedido do desafio | Regras | Feature | Histórias (exemplos) |
|---|---|---|---|
| Leiloeiro cria lotes a partir de itens de API pública | `BR-LOT-01`, `BR-LOT-02`, `BR-EXT-01` | F03, F04 | `US-CAT-01`, `US-LOT-01` |
| Início, fim, lance inicial e incremento mínimo | `BR-LOT-02`, `BR-LOT-03` | F04 | `US-LOT-02`, `US-LOT-03` |
| Licitante deposita saldo simulado | `BR-WALLET-02` | F02 | `US-WAL-02`, `US-WAL-03` |
| Lances só enquanto ao vivo | `BR-BID-01` | F06 | `US-BID-06`, `US-BID-07` |
| Primeiro lance ≥ inicial; seguintes ≥ atual + incremento | `BR-BID-02`, `BR-BID-03` | F06 | `US-BID-02`, `US-BID-03` |
| Líder não cobre o próprio lance | `BR-BID-04` | F06 | `US-BID-04` |
| Disponível = total − comprometido | `BR-WALLET-01` | F02 | `US-WAL-01` |
| Anti-sniping (prorrogação) | `BR-TIME-01`, `BR-TIME-02` | F06 | `US-BID-15` a `US-BID-18` |
| Liquidação: debita vencedor, credita leiloeiro | `BR-SETTLE-01` | F08 | `US-SET-02` |
| Comprovante compartilhável | `BR-SETTLE-06` | F09 | `US-SET-06`, `US-SET-07` |
| Auditoria pública sem login | `BR-AUD-01` | F10 | `US-AUD-01` |
| Histórico à prova de adulteração, com técnica explicada | `BR-AUD-02` a `BR-AUD-06` | F10, F11 | `US-AUD-03` a `US-AUD-10` |
| Privacidade (sem dados pessoais) | `BR-PRIV-01` a `BR-PRIV-04` | F09, F10 | `US-AUD-13` a `US-AUD-16` |
| API externa fora não quebra vitrine, salas, auditoria, comprovante | `BR-EXT-02`, `BR-EXT-03` | F03 | `US-CAT-04`, `US-CAT-09` |
| Dados de demonstração (seed) | — | F11 | `US-QA-11`, `US-QA-12` |
| README e deploy | — | F11 | `US-QA-13`, `US-QA-14` |
| Vitrine (ao vivo, agendados, encerrados) | `BR-LOT-05`, `BR-LOT-06` | F05 | `US-LOT-14` a `US-LOT-16` |
| Sala do lote em tempo real, sem recarregar | `BR-PERF-03` | F07 | `US-RT-01` a `US-RT-07` |
| Carteira do licitante e "meus arremates" | `BR-WALLET-07`, `BR-SETTLE-06` | F02, F09 | `US-WAL-08`, `US-SET-10` |
| Mensagens de recusa claras | `BR-BID-06`, `BR-BID-07` | F06, F07 | `US-BID-09`, `US-BID-19` |
| Opcionais: busca/filtro, cancelamento com estorno, Docker Compose, testes, modo escuro | — | O1, O2, O3, O4, O5 | `US-LOT-18`, `US-QA-17`, `US-QA-18` |

## 7. Critérios de sucesso

O produto é considerado pronto quando **todos** os itens abaixo estiverem verdadeiros e registrados no [progress-tracker](../delivery/progress-tracker.md):

- [ ] Os 27 casos de uso (UC01–UC27) têm teste E2E com o cenário de sucesso e cada recusa listada ([use-cases-and-tests.md](use-cases-and-tests.md)). UC24 e UC25 só entram se os opcionais O1 e O5 forem feitos.
- [ ] Cada uma das 99 regras `BR-*` tem pelo menos um teste automatizado e é citada no código (`BR-QA-01`).
- [ ] O cenário de aceite do motor de lances (lance inicial 100, incremento 10) passa por inteiro: 90 recusado; 100 aceito; líder com 150 recusado; B com 105 recusado (mínimo 110); B com 110 aceito e A liberado; A com 100 disponível dando 120 recusado por saldo; lance com 1:30 prorroga +2 min; lance com 5:00 não prorroga; B e C com 120 ao mesmo tempo, só o primeiro entra.
- [ ] As sete formas de adulteração (valor, autor, horário, remoção do meio, remoção do último, inserção, troca de ordem) são detectadas, com o ponto da quebra indicado.
- [ ] Prorrogação para no teto de 10 minutos e o encerramento respeita o fim vigente.
- [ ] Liquidação é única mesmo com execuções concorrentes do fechamento; a soma dos saldos do sistema se conserva.
- [ ] Com a API externa fora do ar, vitrine, sala, carteira, auditoria e comprovante funcionam normalmente.
- [ ] Atualização para logados em até 2 s; carga de visitantes não degrada lances (UC21, UC26).
- [ ] Todo texto da interface existe em `en` e `pt-BR` (teste de paridade passa) e o código está em inglês.
- [ ] Turnstile invisível ativo em todas as rotas, com os cenários passa, falha, duplicado e Cloudflare fora cobertos.
- [ ] Seed, deploy público, README completo (inclui como adulterar e o roteiro de avaliação), declaração de uso de IA e vídeos de demonstração entregues.
- [ ] Um único comando roda os testes de front, back e E2E; falhas de E2E geram screenshot e trace.

## 8. Premissas

| # | Premissa |
|---|---|
| P1 | Moeda única BRL; valores em centavos inteiros; exibição com duas casas |
| P2 | O depósito é simulado e creditado de imediato; limite técnico de R$ 1.000.000,00 por depósito (`RULES.MAX_DEPOSIT_CENTS`) |
| P3 | Senha com no mínimo 8 caracteres (`RULES.MIN_PASSWORD_LENGTH`) |
| P4 | Listas paginadas de 12 itens (`RULES.PAGE_SIZE`) |
| P5 | O relógio do servidor é a única fonte de verdade para estados, prazos e fechamento |
| P6 | O nome "Casa Áurea Leilões" e o logotipo "CA" são provisórios |
| P7 | A API Scryfall tem limites de uso; o produto os trata como estado esperado (`SEARCH_RATE_LIMITED`) |
| P8 | Itens e imagens de exemplo vêm da Scryfall; valores, nomes e horários do seed são fictícios |
| P9 | Horários do lote são informados no fuso do leiloeiro e exibidos com o fuso explícito na revisão |
| P10 | O avaliador usa contas do seed descritas no README |

## 9. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Limite ou queda da API Scryfall | Cópia do item no lote, cache de consultados, estados de erro dedicados (`BR-EXT-02`, `BR-EXT-03`) |
| Lances simultâneos gerando saldo negativo ou duplicidade | Trava do lote antes das carteiras, ordem fixa, idempotência (`BR-BID-08`, `BR-WALLET-06`) |
| Divergência de relógio entre navegador e servidor | Decisão sempre no servidor; cronômetro segue o relógio do servidor (`BR-TIME-04`) |
| Carga de visitantes afetando lances | Leitura pública separada do caminho de escrita; visitantes sem socket (`BR-PERF-*`) |
| Cloudflare indisponível | Falha fechada com aviso claro (`BR-SEC-07`) |
| Testes de tempo lentos ou instáveis | Relógio e catálogo controláveis em modo de teste (`BR-QA-06`, `BR-QA-07`) |

## 10. Glossário

Veja [glossary.md](glossary.md) para o mapeamento Português → Inglês dos termos de domínio (leiloeiro/auctioneer, licitante/bidder, lote/lot, prorrogação/extension, pseudônimo/pseudonym etc.) e dos termos técnicos usados nesta documentação.
