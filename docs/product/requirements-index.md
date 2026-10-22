# Índice de requisitos

> Tabela compacta de **todas** as regras de negócio `BR-*`, dos requisitos não funcionais e dos itens opcionais. O texto completo e normativo de cada regra está em [requirements.md](requirements.md) (fonte detalhada; em conflito vale ele e `packages/shared`). Histórias: [user-stories.md](user-stories.md). Testes por caso de uso: [use-cases-and-tests.md](use-cases-and-tests.md).

## 1. Regras de negócio (BR-*)

Cada regra tem prefixo `BR-` (business rule). Total: **99 regras** em **13 grupos**. Todas têm pelo menos uma história.

| Grupo | Nome | Regras |
|---|---|---|
| `BR-USER` | Conta e acesso | 4 |
| `BR-WALLET` | Carteira | 8 |
| `BR-LOT` | Lote | 11 |
| `BR-BID` | Lance | 11 |
| `BR-TIME` | Tempo e prorrogação | 5 |
| `BR-SETTLE` | Liquidação e comprovante | 7 |
| `BR-AUD` | Auditoria | 8 |
| `BR-PRIV` | Privacidade | 4 |
| `BR-EXT` | API externa | 6 |
| `BR-RBAC` | Papéis e permissões | 8 |
| `BR-PERF` | Desempenho e isolamento | 6 |
| `BR-SEC` | Segurança anti-bot | 9 |
| `BR-QA` | Qualidade e testes | 12 |

### BR-USER — Conta e acesso

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-USER-01` | Dois papéis distintos: leiloeiro vende, licitante compra | auth | F01 | `US-AUTH-03`, `US-AUTH-09`, `US-BID-05` | UC01, UC03, UC11, UC12 |
| `BR-USER-02` | Cadastro com nome, e-mail, senha e papel público; um e-mail = uma conta = um papel | auth | F01 | `US-AUTH-01`, `US-AUTH-02`, `US-AUTH-03` | UC01, UC03 |
| `BR-USER-03` | Login mantém sessão; áreas restritas exigem login e papel, com mensagem e destino úteis | auth | F01 | `US-AUTH-04`, `US-AUTH-05`, `US-AUTH-06`, `US-AUTH-08`, `US-AUTH-12` | UC02, UC03, UC11 |
| `BR-USER-04` | Sem recuperação de senha | auth | F01 | `US-AUTH-07` | UC02 |

### BR-WALLET — Carteira

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-WALLET-01` | Disponível = total − comprometido | payments | F02 | `US-WAL-01` | UC05 |
| `BR-WALLET-02` | Depósito simulado: valor > 0, 2 casas, crédito imediato | payments | F02 | `US-WAL-02`, `US-WAL-03`, `US-WAL-09` | UC04, UC05 |
| `BR-WALLET-03` | Ao liderar, o lance atual fica comprometido | payments | F02, F06 | `US-WAL-04`, `US-RT-04` | UC05, UC13 |
| `BR-WALLET-04` | Ao ser superado, o valor volta ao disponível imediatamente | payments | F02, F06 | `US-WAL-05`, `US-BID-03`, `US-RT-04`, `US-RT-05` | UC05, UC12, UC13 |
| `BR-WALLET-05` | Lance só aceito se o valor integral couber no disponível | payments | F02, F06 | `US-WAL-06` | UC12 |
| `BR-WALLET-06` | Total e disponível nunca negativos, mesmo com lances simultâneos | payments | F02, F06 | `US-WAL-07`, `US-BID-10`, `US-BID-11` | UC12, UC13 |
| `BR-WALLET-07` | Todo movimento aparece no extrato (data, tipo, valor) | payments | F02 | `US-WAL-02`, `US-WAL-08` | UC04, UC05 |
| `BR-WALLET-08` | Leiloeiro recebe o crédito dos arremates; painel mostra o total recebido | payments | F02, F04, F08 | `US-SET-12` | UC09 |

### BR-LOT — Lote

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-LOT-01` | Todo lote nasce de um item externo, com cópia completa guardada | auctions | F03, F04 | `US-CAT-09`, `US-CAT-10`, `US-LOT-01` | UC07, UC20 |
| `BR-LOT-02` | Obrigatórios: item, lance inicial, incremento, início e fim; descrição opcional | auctions | F04 | `US-LOT-01` | UC07 |
| `BR-LOT-03` | Validações: lance e incremento > 0, fim > início, início não passado, duração ≥ 5 min | auctions | F04 | `US-LOT-02`, `US-LOT-05` | UC07 |
| `BR-LOT-04` | Sem rascunho; publicar com "Começar agora" ou "Agendar"; fuso explícito na revisão | auctions | F04 | `US-LOT-03`, `US-LOT-04` | UC07 |
| `BR-LOT-05` | Estados Agendado / Ao vivo / Encerrado / Cancelado; mudança por tempo é automática | auctions | F04, F05, F08 | `US-LOT-03`, `US-LOT-07`, `US-LOT-13`, `US-LOT-14`, `US-LOT-16`, `US-LOT-17`, `US-LOT-18`, `US-RT-10` | UC07, UC09, UC10, UC15, UC21, UC24 |
| `BR-LOT-06` | Cancelados fora da vitrine; link direto mostra "lote cancelado" | auctions | F04, F05 | `US-LOT-12`, `US-LOT-14`, `US-LOT-15`, `US-LOT-17` | UC08, UC10 |
| `BR-LOT-07` | Só o leiloeiro dono cancela, e só se não houver lances | auctions | F04 | `US-LOT-08`, `US-LOT-09`, `US-LOT-10` | UC08, UC23 |
| `BR-LOT-08` | Lote com lances não pode ser cancelado (sem estorno) | auctions | F04 | `US-LOT-09` | UC08, UC23 |
| `BR-LOT-09` | Sem edição após publicar; revisão avisa disso | auctions | F04 | `US-LOT-04` | UC07 |
| `BR-LOT-10` | Mesmo item não pode estar em dois lotes Agendados/Ao vivo; índice único parcial; "Em leilão" na busca | auctions | F03, F04 | `US-CAT-06`, `US-LOT-06` | UC06, UC07 |
| `BR-LOT-11` | Cancelamento × primeiro lance simultâneos: vale o que chegou primeiro | auctions | F04, F06 | `US-LOT-11` | UC08 |

### BR-BID — Lance

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-BID-01` | Lance só em lote Ao vivo; início inclusivo, fim vigente exclusivo; relógio do servidor | auctions | F06 | `US-BID-01`, `US-BID-06`, `US-BID-07` | UC12, UC14 |
| `BR-BID-02` | Primeiro lance ≥ lance inicial | auctions | F06 | `US-BID-01`, `US-BID-02` | UC12 |
| `BR-BID-03` | Lances seguintes ≥ lance atual + incremento mínimo | auctions | F06 | `US-BID-03` | UC12, UC13 |
| `BR-BID-04` | Líder não pode cobrir o próprio lance | auctions | F06 | `US-BID-04` | UC12, UC13 |
| `BR-BID-05` | Só quem tem `bid.place`; visitante vai ao login e volta com o valor preservado | auctions, auth | F01, F06 | `US-AUTH-12`, `US-BID-05` | UC02, UC03, UC11, UC12 |
| `BR-BID-06` | Todo lance é aceito ou recusado com UM motivo; recusa não deixa rastro | auctions | F06 | `US-BID-08`, `US-BID-09`, `US-BID-10`, `US-BID-19`, `US-I18N-03` | UC12 |
| `BR-BID-07` | Ordem de verificação: login/papel, estado do lote, já ganhando, abaixo do mínimo, saldo | auctions | F06 | `US-WAL-06`, `US-BID-02`, `US-BID-03`, `US-BID-04`, `US-BID-06`, `US-BID-08`, `US-BID-09`, `US-BID-19` | UC12, UC13 |
| `BR-BID-08` | Simultâneos: um por vez, na ordem de chegada; o segundo é reavaliado | auctions | F06 | `US-WAL-07`, `US-LOT-11`, `US-BID-11` | UC08, UC12, UC13 |
| `BR-BID-09` | Reenvio acidental (`idempotencyKey`) não gera dois lances | auctions | F06 | `US-BID-12` | UC12 |
| `BR-BID-10` | Cada lance aceito recebe `seq` e horário do servidor | auctions | F06 | `US-BID-01`, `US-BID-13` | UC12, UC18 |
| `BR-BID-11` | Posição: ranking dos licitantes pelo maior lance de cada um; 1º = líder | auctions | F06, F07 | `US-BID-14`, `US-RT-01`, `US-RT-04`, `US-SET-10` | UC11, UC13, UC16 |

### BR-TIME — Tempo e prorrogação

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-TIME-01` | Lance com ≤ 2 min restantes prorroga: novo fim = fim atual + 2 min | auctions | F06 | `US-BID-15`, `US-BID-16`, `US-SET-05` | UC14, UC15 |
| `BR-TIME-02` | Soma das prorrogações ≤ 10 min (5 prorrogações); depois o fim não muda | auctions | F06 | `US-BID-17` | UC14 |
| `BR-TIME-03` | Prorrogação registrada no histórico e avisada na sala | auctions | F06, F07, F10 | `US-BID-18`, `US-AUD-08` | UC14, UC18 |
| `BR-TIME-04` | Horários e contagem seguem o relógio do servidor | auctions, realtime | F06, F07 | `US-BID-07`, `US-RT-01`, `US-RT-06` | UC11, UC12, UC14, UC21 |
| `BR-TIME-05` | Abertura e encerramento no horário, mesmo sem ninguém conectado | auctions | F04, F08 | `US-LOT-03`, `US-LOT-07`, `US-SET-01` | UC07, UC10, UC15 |

### BR-SETTLE — Liquidação e comprovante

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-SETTLE-01` | Encerrar com líder: debita vencedor, credita leiloeiro, gera comprovante | auctions, payments | F08 | `US-RT-10`, `US-SET-02`, `US-SET-05`, `US-SET-11` | UC05, UC10, UC14, UC15, UC16, UC21 |
| `BR-SETTLE-02` | Sem lances: fecha sem vencedor e sem movimentação | auctions | F08 | `US-SET-03`, `US-SET-11` | UC15, UC16 |
| `BR-SETTLE-03` | Liquidação única e completa (tudo ou nada), nunca duas vezes | auctions, payments | F08 | `US-SET-01`, `US-SET-04` | UC15 |
| `BR-SETTLE-04` | Liquidação não falha por saldo (já estava comprometido) | payments | F08 | `US-SET-02` | UC15 |
| `BR-SETTLE-05` | Sem comissão: leiloeiro recebe 100% | payments | F08 | `US-SET-02`, `US-SET-12` | UC09, UC15 |
| `BR-SETTLE-06` | Comprovante: código imprevisível, item, valor, data, leiloeiro, pseudônimo, nº de lances, auditoria, impressão digital | auctions | F08, F09 | `US-SET-06`, `US-SET-07`, `US-SET-08`, `US-SET-10`, `US-SET-11`, `US-AUD-12` | UC15, UC16, UC17, UC18 |
| `BR-SETTLE-07` | Leiloeiro vê por lote encerrado se foi arrematado e por quanto, e o total recebido | auctions | F04, F08 | `US-SET-12` | UC09 |

### BR-AUD — Auditoria

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-AUD-01` | Histórico público, sem login, ao vivo ou encerrado | audit | F10 | `US-SET-07`, `US-AUD-01`, `US-AUD-11` | UC17, UC18 |
| `BR-AUD-02` | Selo Íntegro/Adulterado recalculado a cada acesso | audit | F10 | `US-AUD-02`, `US-AUD-11` | UC18 |
| `BR-AUD-03` | Alteração de valor/autor/horário, remoção ou inserção detectadas, inclusive direto no banco | audit | F10 | `US-AUD-03`, `US-AUD-04`, `US-AUD-05` | UC18 |
| `BR-AUD-04` | Remoção dos últimos lances detectada (`chainHead` amarrado ao lote e ao comprovante) | audit | F10 | `US-AUD-06`, `US-AUD-12` | UC17, UC18 |
| `BR-AUD-05` | Quando adulterado, indica a partir de qual `seq` a sequência não é confiável | audit | F10 | `US-AUD-07` | UC18 |
| `BR-AUD-06` | Técnica explicada no README com passo a passo para adulterar | audit | F10, F11 | `US-AUD-03`, `US-AUD-10`, `US-QA-14` | UC18, UC22 |
| `BR-AUD-07` | Prorrogações e cancelamento fazem parte do histórico auditado | audit | F10 | `US-BID-18`, `US-AUD-08` | UC14, UC18 |
| `BR-AUD-08` | Auditoria independe da API externa | audit | F10 | `US-SET-09`, `US-AUD-09` | UC17, UC18, UC20 |

### BR-PRIV — Privacidade

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-PRIV-01` | Auditoria e comprovante nunca expõem nome, e-mail ou id interno | audit, auctions | F09, F10 | `US-SET-07`, `US-AUD-13` | UC17, UC18, UC19 |
| `BR-PRIV-02` | Pseudônimo estável dentro do lote e diferente entre lotes | audit, auctions | F07, F10 | `US-AUD-14`, `US-I18N-05` | UC19 |
| `BR-PRIV-03` | Na sala, o logado vê os próprios lances como "Você" | auctions | F07 | `US-AUD-15` | UC13, UC19 |
| `BR-PRIV-04` | Leiloeiro aparece pelo nome de exibição | auctions | F07, F09 | `US-AUD-16` | UC17, UC19 |

### BR-EXT — API externa

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-EXT-01` | Itens só entram pela API pública escolhida (Scryfall) | catalog | F03 | `US-CAT-01` | UC06 |
| `BR-EXT-02` | Vitrine, salas, lances, carteira, auditoria e comprovante usam só a cópia guardada | catalog, auctions | F03, F04 | `US-CAT-04`, `US-CAT-09`, `US-SET-09`, `US-AUD-09` | UC06, UC07, UC17, UC18, UC20 |
| `BR-EXT-03` | Falha/limite da API afeta só a busca; painel avisa e oferece itens já consultados | catalog | F03 | `US-CAT-04`, `US-CAT-05`, `US-CAT-10` | UC06, UC07, UC20 |
| `BR-EXT-04` | Imagem com alternativa se o endereço externo falhar | catalog | F03 | `US-CAT-03`, `US-CAT-08` | UC06, UC17, UC20 |
| `BR-EXT-05` | Buscas repetidas reaproveitam resultado recente; busca após pausa de digitação | catalog | F03 | `US-CAT-02` | UC06 |
| `BR-EXT-06` | Fonte e créditos exibidos no lote | catalog | F03 | `US-CAT-07` | UC17 |

### BR-RBAC — Papéis e permissões

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-RBAC-01` | Toda ação protegida por permissão, não por nome de papel | auth | F01 | `US-AUTH-09`, `US-LOT-13` | UC03, UC09 |
| `BR-RBAC-02` | Papel = conjunto de permissões; iniciais Visitante, Licitante, Leiloeiro | auth | F01 | `US-AUTH-09`, `US-AUTH-11` | UC03 |
| `BR-RBAC-03` | Novas permissões e papéis podem ser criados depois, como dados | auth | F01 | `US-AUTH-11` | UC03 |
| `BR-RBAC-04` | Cada papel indica se pode ser escolhido no cadastro público (`publicSignup`) | auth | F01 | `US-AUTH-01` | UC01 |
| `BR-RBAC-05` | A separação do enunciado vem das permissões | auth | F01 | `US-AUTH-09` | UC03 |
| `BR-RBAC-06` | Interface esconde menus por permissão e o servidor sempre confere de novo | auth | F01 | `US-AUTH-10` | UC03 |
| `BR-RBAC-07` | Recusa por permissão: `FORBIDDEN` (mensagem diz qual ação) | auth | F01 | `US-AUTH-09`, `US-BID-05` | UC03, UC11, UC12 |
| `BR-RBAC-08` | Papéis e permissões criados por dados iniciais ou script; sem tela administrativa | auth | F01 | `US-AUTH-11` | UC03 |

### BR-PERF — Desempenho e isolamento

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-PERF-01` | Visitantes só leem; sua carga nunca atrasa nem derruba lances | realtime, auctions | F07 | `US-RT-03`, `US-RT-08` | UC11, UC26 |
| `BR-PERF-02` | Falha/lentidão na leitura pública afeta só a visualização | realtime, auctions | F07 | `US-RT-09` | UC26 |
| `BR-PERF-03` | Logados: tempo real por socket (meta ≤ 2 s); visitantes: consulta a cada 5 s | realtime | F07 | `US-RT-02`, `US-RT-03`, `US-RT-05`, `US-RT-06`, `US-RT-07` | UC05, UC11, UC13, UC21, UC26 |
| `BR-PERF-04` | Cartões da vitrine atualizam por consulta periódica para todos | auctions | F05 | `US-LOT-16` | UC10 |
| `BR-PERF-05` | Auditoria e comprovante públicos não competem com a operação de lances | audit, auctions | F07, F10 | `US-RT-08` | UC26 |
| `BR-PERF-06` | Arquitetura trata o isolamento de leitura e escrita desde o início | realtime, auctions | F07 | `US-RT-08` | UC26 |

### BR-SEC — Segurança anti-bot

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-SEC-01` | Toda rota exige verificação Cloudflare Turnstile | security | F13 | `US-SEC-01` | UC27 |
| `BR-SEC-02` | Modo invisível: sem caixa nem desafio | security | F13 | `US-SEC-01` | UC27 |
| `BR-SEC-03` | Validação sempre no servidor (siteverify) antes de atender a rota | security | F13 | `US-SEC-02` | UC27 |
| `BR-SEC-04` | Token de uso único (5 min): toda escrita leva token novo | security | F13 | `US-SEC-03`, `US-SEC-06` | UC27 |
| `BR-SEC-05` | Leituras e socket usam o passe de leitura `ts_pass` (TTL 4 min) | security | F13 | `US-SEC-04`, `US-SEC-06` | UC27 |
| `BR-SEC-06` | Token/passe ausente, vencido, reutilizado ou reprovado → `TURNSTILE_FAILED` | security | F13 | `US-SEC-05`, `US-I18N-03` | UC12, UC27 |
| `BR-SEC-07` | Cloudflare indisponível: todas as rotas recusadas (falha fechada) | security | F13 | `US-SEC-07` | UC27 |
| `BR-SEC-08` | Chaves em variáveis de ambiente; chaves de teste em dev/E2E | security | F13 | `US-SEC-08`, `US-QA-10`, `US-QA-14` | UC22, UC27 |
| `BR-SEC-09` | Mensagens de erro genéricas | security | F13 | `US-AUTH-05`, `US-SEC-05`, `US-SEC-09` | UC02, UC27 |

### BR-QA — Qualidade e testes

| ID | Regra (resumo) | Domínio | Features | Histórias | Casos de uso |
|---|---|---|---|---|---|
| `BR-QA-01` | Cada BR e cada critério de aceite tem ≥ 1 teste automatizado | testing | F12 | `US-QA-01`, `US-QA-19` | — |
| `BR-QA-02` | Unitários do front com Vitest | testing | F12 | `US-I18N-02`, `US-QA-02` | — |
| `BR-QA-03` | Unitários do back com Jest + SWC | testing | F12 | `US-QA-02` | — |
| `BR-QA-04` | E2E com Playwright para todos os casos de uso | testing | F12 | `US-QA-03` | UC01, UC27 |
| `BR-QA-05` | E2E roda contra a app real; só API externa e relógio controlados | testing | F12 | `US-QA-03` | UC01, UC27 |
| `BR-QA-06` | Relógio controlável (ClockService + /api/test/clock) | testing | F12 | `US-QA-04` | UC14, UC15 |
| `BR-QA-07` | API externa substituível por respostas controladas | testing | F12 | `US-QA-05` | UC06, UC20 |
| `BR-QA-08` | Cada E2E parte de estado conhecido e é independente | testing | F12 | `US-QA-06` | — |
| `BR-QA-09` | Tempo real/concorrência/reconexão com vários contextos de navegador | testing | F12 | `US-QA-07` | UC12, UC21, UC26 |
| `BR-QA-10` | Adulteração testada alterando o banco diretamente | testing | F12 | `US-QA-08` | UC18 |
| `BR-QA-11` | Um comando roda tudo; falha de E2E gera screenshot e trace | testing | F12 | `US-QA-09` | — |
| `BR-QA-12` | E2E usa as chaves de teste do Turnstile | testing | F12, F13 | `US-QA-10` | UC27 |

## 2. Features (F00–F13)

| Feature | Nome | Regras (prefixo `BR-`) | Histórias (prefixo `US-`) | Casos de uso |
|---|---|---|---|---|
| **F00** | Contrato compartilhado (`packages/shared`) | — | I18N-01, I18N-03, I18N-04, I18N-05, I18N-06, QA-19 (6) | — |
| **F01** | Contas e acesso (+ RBAC) | USER-01, USER-02, USER-03, USER-04, BID-05, RBAC-01, RBAC-02, RBAC-03, RBAC-04, RBAC-05, RBAC-06, RBAC-07, RBAC-08 | AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTH-06, AUTH-07, AUTH-08, AUTH-09, AUTH-10, AUTH-11, AUTH-12, BID-05, SEC-09 (14) | UC01, UC02, UC03 |
| **F02** | Carteira | WALLET-01, WALLET-02, WALLET-03, WALLET-04, WALLET-05, WALLET-06, WALLET-07, WALLET-08 | WAL-01, WAL-02, WAL-03, WAL-04, WAL-05, WAL-06, WAL-07, WAL-08, WAL-09, RT-05 (10) | UC04, UC05 |
| **F03** | Catálogo externo | LOT-01, LOT-10, EXT-01, EXT-02, EXT-03, EXT-04, EXT-05, EXT-06 | CAT-01, CAT-02, CAT-03, CAT-04, CAT-05, CAT-06, CAT-07, CAT-08, CAT-09, CAT-10, QA-05 (11) | UC06, UC20 |
| **F04** | Lotes + painel do leiloeiro | WALLET-08, LOT-01, LOT-02, LOT-03, LOT-04, LOT-05, LOT-06, LOT-07, LOT-08, LOT-09, LOT-10, LOT-11, TIME-05, SETTLE-07, EXT-02 | CAT-06, CAT-09, CAT-10, LOT-01, LOT-02, LOT-03, LOT-04, LOT-05, LOT-06, LOT-07, LOT-08, LOT-09, LOT-10, LOT-11, LOT-13, SET-12 (16) | UC07, UC08, UC09, UC23 |
| **F05** | Vitrine | LOT-05, LOT-06, PERF-04 | CAT-08, LOT-12, LOT-14, LOT-15, LOT-16, LOT-17, LOT-18, QA-18 (8) | UC10, UC24, UC25 |
| **F06** | Motor de lances | WALLET-03, WALLET-04, WALLET-05, WALLET-06, LOT-11, BID-01, BID-02, BID-03, BID-04, BID-05, BID-06, BID-07, BID-08, BID-09, BID-10, BID-11, TIME-01, TIME-02, TIME-03, TIME-04 | WAL-04, WAL-05, WAL-06, WAL-07, LOT-11, BID-01, BID-02, BID-03, BID-04, BID-05, BID-06, BID-07, BID-08, BID-09, BID-10, BID-11, BID-12, BID-13, BID-14, BID-15, BID-16, BID-17, BID-18, BID-19, I18N-03 (25) | UC12, UC13, UC14 |
| **F07** | Sala ao vivo | BID-11, TIME-03, TIME-04, PRIV-02, PRIV-03, PRIV-04, PERF-01, PERF-02, PERF-03, PERF-05, PERF-06 | AUTH-12, CAT-07, CAT-08, BID-14, BID-18, BID-19, RT-01, RT-02, RT-03, RT-04, RT-05, RT-06, RT-07, RT-08, RT-09, RT-10, AUD-14, AUD-15, AUD-16, SEC-06, QA-18 (21) | UC11, UC13, UC19, UC21, UC25, UC26 |
| **F08** | Encerramento e liquidação | WALLET-08, LOT-05, TIME-05, SETTLE-01, SETTLE-02, SETTLE-03, SETTLE-04, SETTLE-05, SETTLE-06, SETTLE-07 | LOT-07, RT-10, SET-01, SET-02, SET-03, SET-04, SET-05, SET-06, SET-11, SET-12 (10) | UC09, UC15 |
| **F09** | Meus arremates e comprovante público | SETTLE-06, PRIV-01, PRIV-04 | SET-06, SET-07, SET-08, SET-09, SET-10, SET-11, AUD-12, AUD-13, AUD-16 (9) | UC16, UC17, UC19 |
| **F10** | Auditoria | TIME-03, AUD-01, AUD-02, AUD-03, AUD-04, AUD-05, AUD-06, AUD-07, AUD-08, PRIV-01, PRIV-02, PERF-05 | BID-13, BID-18, RT-08, AUD-01, AUD-02, AUD-03, AUD-04, AUD-05, AUD-06, AUD-07, AUD-08, AUD-09, AUD-10, AUD-11, AUD-12, AUD-13, AUD-14, QA-08 (18) | UC18, UC19 |
| **F11** | Entrega (seed, deploy, README) | AUD-06 | AUD-10, QA-11, QA-12, QA-13, QA-14, QA-15, QA-16, QA-17 (8) | UC22 |
| **F12** | Testes | QA-01, QA-02, QA-03, QA-04, QA-05, QA-06, QA-07, QA-08, QA-09, QA-10, QA-11, QA-12 | SEC-08, I18N-02, QA-01, QA-02, QA-03, QA-04, QA-05, QA-06, QA-07, QA-08, QA-09, QA-10, QA-16 (13) | — |
| **F13** | Turnstile invisível | SEC-01, SEC-02, SEC-03, SEC-04, SEC-05, SEC-06, SEC-07, SEC-08, SEC-09, QA-12 | SEC-01, SEC-02, SEC-03, SEC-04, SEC-05, SEC-06, SEC-07, SEC-08, SEC-09, QA-10 (10) | UC27 |

## 3. Regras numéricas e limites

Fonte: `packages/shared/src/rules.ts` (constante `RULES`). Valores nesta tabela devem ser iguais aos do código.

| Constante | Valor | Regra |
|---|---|---|
| `MIN_LOT_DURATION_MS` | 5 min | `BR-LOT-03` |
| `EXTENSION_WINDOW_MS` | 2 min (janela de prorrogação) | `BR-TIME-01` |
| `EXTENSION_STEP_MS` | 2 min (somados ao fim vigente) | `BR-TIME-01` |
| `MAX_TOTAL_EXTENSION_MS` | 10 min (5 prorrogações) | `BR-TIME-02` |
| `VISITOR_POLL_MS` | 5 s | `BR-PERF-03` |
| `SHOWCASE_POLL_MS` | 10 s | `BR-PERF-04` |
| `MAX_DEPOSIT_CENTS` | R$ 1.000.000,00 por depósito | `BR-WALLET-02` |
| `MIN_PASSWORD_LENGTH` | 8 caracteres | `BR-USER-02` |
| `PAGE_SIZE` | 12 itens por página | `BR-LOT-05` (vitrine), `BR-WALLET-07` (extrato) |
| `TURNSTILE_PASS_TTL_MS` | 4 min (passe de leitura `ts_pass`) | `BR-SEC-05` |
| Validade do token Turnstile | 5 min, uso único | `BR-SEC-04` |
| Sessão (cookie `session`) | JWT httpOnly, 7 dias, SameSite=Lax | `BR-USER-03` |
| Meta de tempo real | ≤ 2 s | `BR-PERF-03` |

## 4. Catálogo de motivos de recusa

Códigos estáveis em `packages/shared/src/errors.ts` (a API responde em inglês; a interface traduz pelo `code`). A coluna "Histórias" mostra onde o motivo é exercitado nos critérios de aceite.

| Código | HTTP | Dados (`data`) | Histórias |
|---|---|---|---|
| `BID_LOT_NOT_STARTED` | 409 | startsAt | `US-BID-06` |
| `BID_LOT_ENDED` | 409 | — | `US-BID-06`, `US-BID-07`, `US-BID-09`, `US-BID-17` |
| `BID_LOT_CANCELLED` | 409 | — | `US-LOT-11`, `US-BID-06` |
| `BID_ALREADY_LEADING` | 409 | currentBidCents | `US-BID-04`, `US-BID-09` |
| `BID_BELOW_MINIMUM` | 409 | minNextBidCents, currentBidCents | `US-BID-02`, `US-BID-03`, `US-BID-09`, `US-BID-11` |
| `BID_INSUFFICIENT_BALANCE` | 409 | availableCents, missingCents | `US-WAL-06`, `US-WAL-07` |
| `BID_AUCTIONEER_NOT_ALLOWED` | 403 | — | `US-BID-05` |
| `BID_INVALID_AMOUNT` | 400 | — | `US-BID-08` |
| `AUTH_REQUIRED` | 401 | — | `US-AUTH-09`, `US-BID-05` |
| `FORBIDDEN` | 403 | — | `US-AUTH-09` |
| `LOT_NOT_FOUND` | 404 | — | `US-LOT-10`, `US-LOT-12`, `US-AUD-01` |
| `EMAIL_ALREADY_REGISTERED` | 409 | — | `US-AUTH-02`, `US-AUTH-03` |
| `INVALID_CREDENTIALS` | 401 | — | `US-AUTH-05` |
| `VALIDATION_FAILED` | 400 | fields[] | `US-AUTH-02`, `US-LOT-01`, `US-LOT-02` |
| `DEPOSIT_INVALID_AMOUNT` | 400 | — | `US-WAL-03` |
| `LOT_ITEM_ALREADY_AUCTIONED` | 409 | — | `US-LOT-06` |
| `LOT_CANCEL_HAS_BIDS` | 409 | bidCount | `US-LOT-09`, `US-LOT-11` |
| `LOT_CANCEL_ENDED` | 409 | — | `US-LOT-10` |
| `LOT_NOT_OWNED` | 403 | — | `US-LOT-10` |
| `SEARCH_UNAVAILABLE` | 503 | recent[] | `US-CAT-04`, `US-QA-05` |
| `SEARCH_RATE_LIMITED` | 429 | retryAfterSec | `US-CAT-05` |
| `ITEM_UNAVAILABLE` | 404 | — | `US-CAT-10` |
| `RECEIPT_NOT_FOUND` | 404 | — | `US-SET-08` |
| `TURNSTILE_FAILED` | 403 | — | `US-SEC-02`, `US-SEC-03`, `US-SEC-04`, `US-SEC-05`, `US-SEC-07` |
| `INTERNAL_ERROR` | 500 | — | `US-SEC-09` |

## 5. Requisitos não funcionais

Derivados das regras `BR-*` e das regras duras do projeto (`CLAUDE.md` §0). Os identificadores `NFR-*` são locais a este índice e não são citados em código.

| ID | Requisito | Origem | Verificação |
|---|---|---|---|
| NFR-01 | Atualização em tempo real para logados em até 2 s | `BR-PERF-03` | Playwright com dois contextos (UC21) |
| NFR-02 | Visitantes só leem; sua carga não degrada lances, saldo, encerramento e liquidação | `BR-PERF-01`, `BR-PERF-02`, `BR-PERF-05`, `BR-PERF-06` | Teste de carga leve + E2E (UC26) |
| NFR-03 | Visitantes consultam a cada 5 s; vitrine atualiza a cada 10 s | `BR-PERF-03`, `BR-PERF-04` | Vitest (hooks) + Playwright (UC10, UC11) |
| NFR-04 | Consistência sob concorrência: lote bloqueado (`SELECT … FOR UPDATE`) antes das carteiras, em ordem crescente de `userId`; sem deadlock | `BR-BID-08`, `BR-WALLET-06`, `BR-SETTLE-03` | Jest de concorrência (UC12, UC13) |
| NFR-05 | Dinheiro em centavos inteiros (BRL); formatação só na interface | CLAUDE.md regra 5 | Vitest (formatação) + Jest |
| NFR-06 | Relógio único do servidor (`ClockService.now()`); a web segue o relógio do servidor | `BR-TIME-04`, `BR-BID-01` | Jest com relógio controlável (UC14) |
| NFR-07 | Anti-bot invisível em todas as rotas, falha fechada | `BR-SEC-01` a `BR-SEC-09` | Jest + Playwright (UC27) |
| NFR-08 | Privacidade: nenhum dado pessoal em páginas públicas | `BR-PRIV-01` | Jest (DTOs) + Playwright (UC19) |
| NFR-09 | Integridade verificável do histórico, recalculada a cada acesso | `BR-AUD-02`, `BR-AUD-03`, `BR-AUD-04` | Jest + Playwright adulterando o banco (UC18) |
| NFR-10 | Resiliência a falha da API externa: só a busca é afetada | `BR-EXT-02`, `BR-EXT-03` | Playwright com catálogo simulado (UC20) |
| NFR-11 | Interface bilingüe (en e pt-BR) com paridade de chaves; textos fora dos componentes | CLAUDE.md regra 2 | Vitest de paridade |
| NFR-12 | Todo código, banco e API em inglês | CLAUDE.md regra 1 | Revisão e verificação textual |
| NFR-13 | Arquitetura orientada a domínios com dependências explícitas e extraíveis | CLAUDE.md regra 3 | Revisão de arquitetura |
| NFR-14 | Testabilidade: relógio e API externa controláveis, estado conhecido, execução paralela | `BR-QA-06` a `BR-QA-08` | Suítes Jest e Playwright |
| NFR-15 | Idempotência de lances e depósitos por `idempotencyKey` | `BR-BID-09` | Jest (UC04, UC12) |
| NFR-16 | Listas paginadas (12 por página) com `counts` na vitrine | api-contract | Jest + Playwright (UC10) |
| NFR-17 | Deploy público e README detalhado | Desafio original (F11) | Checklist de entrega |
| NFR-18 | Rastreabilidade: toda regra citada no código e em teste | `BR-QA-01` | Matriz de rastreabilidade |

## 6. Itens opcionais e descartados

| Item | Descrição | Feature | Casos de uso | Histórias | Status |
|---|---|---|---|---|---|
| O1 | Busca e filtros na vitrine | F05 | UC24 | `US-LOT-18` | ⬜ Not started |
| O2 | Cancelar lote com lances e estornar | — | — | — | Descartado (`BR-LOT-08`) |
| O3 | Docker Compose | F11 | UC22 | `US-QA-17` | ⬜ Not started |
| O4 | Testes automatizados | F12 | todos | `US-QA-01` a `US-QA-10` | Virou a feature F12 (obrigatória) |
| O5 | Modo escuro | F05, F07 | UC25 | `US-QA-18` | ⬜ Not started |

Itens também fora de escopo: nota fiscal, revenda entre usuários, app nativo, recuperação de senha (`BR-USER-04`), edição de lote publicado (`BR-LOT-09`), comissão (`BR-SETTLE-05`) e tela administrativa de papéis (`BR-RBAC-08`).
