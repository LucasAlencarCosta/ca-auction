# Histórias de usuário — Casa Áurea Leilões

> Organizadas por épico (domínio). Cada história cita as regras `BR-*` ([requirements.md](requirements.md)), os casos de uso `UC*` e as features `F*`. Visão geral: [vision.md](vision.md). Fluxos: [flows.md](flows.md). Rastreio de testes: [use-cases-and-tests.md](use-cases-and-tests.md).

## Como ler

- **ID:** `US-<ÉPICO>-NN` (ex.: `US-BID-07`). Épicos: `AUTH`, `WAL`, `CAT`, `LOT`, `BID`, `RT`, `SET`, `AUD`, `SEC`, `I18N`, `QA`.
- **Prioridade (MoSCoW):** **Must** = obrigatório para o desafio ou decisão do time; **Should** = importante, entra se o prazo permitir; **Could** = opcional (O1 busca/filtro, O3 Docker Compose, O5 modo escuro).
- **Critérios de aceite:** formato **Dado / Quando / Então** com valores concretos (lance inicial R$ 100,00, incremento R$ 10,00, extensão de 2 min com teto de 10 min). Valores monetários são guardados em centavos (R$ 100,00 = `10000`).
- **Status:** cada história tem três caixas, preenchidas pela equipe e pela etapa de validação: Implementado, Testado (automatizado) e Validado (evidência registrada no [progress-tracker](../delivery/progress-tracker.md)).
- **Resultado da validação (2026-10-23):** a coluna Status e as caixas foram preenchidas pelo validador independente. ✅ = todas as regras `BR-*` citadas estão ✅ na [matriz de rastreabilidade](../delivery/requirements-traceability.md) e os testes existem (Jest/Vitest executados; E2E enumerado mas **não reexecutado** pelo validador); 🟡 = parcial (ver nota da regra ou do entregável); ⬜ = não feito. A verificação foi por regra e por caso de uso, não critério a critério.
- **Papéis em exemplos:** A, B e C são licitantes; L1 e L2 são leiloeiros. Pseudônimos têm 4 caracteres (ex.: `7F3A`).

## Resumo por épico

| Épico | Nome | Domínio | Features | Histórias | Must | Should | Could |
|---|---|---|---|---|---|---|---|
| `AUTH` | Conta e acesso (Auth & Access) | auth | F01 | 12 | 9 | 3 | 0 |
| `WAL` | Carteira (Payments / Wallet) | payments | F02 | 9 | 8 | 1 | 0 |
| `CAT` | Catálogo externo (Catalog) | catalog | F03 | 10 | 6 | 4 | 0 |
| `LOT` | Lotes e vitrine (Lots & Showcase) | auctions | F04, F05 | 18 | 16 | 1 | 1 |
| `BID` | Lances e prorrogação (Bidding & Anti-sniping) | auctions | F06 | 19 | 19 | 0 | 0 |
| `RT` | Tempo real (Real-time) | realtime | F07 | 10 | 8 | 2 | 0 |
| `SET` | Liquidação e comprovantes (Settlement & Receipts) | auctions, payments | F08, F09 | 12 | 11 | 1 | 0 |
| `AUD` | Auditoria e privacidade (Audit & Privacy) | audit | F10 | 16 | 14 | 2 | 0 |
| `SEC` | Segurança anti-bot (Security / Turnstile) | security | F13 | 9 | 8 | 1 | 0 |
| `I18N` | Internacionalização (i18n) | web (shared) | F00 | 6 | 4 | 2 | 0 |
| `QA` | Qualidade e entrega (Quality & Delivery) | testing | F11, F12 | 19 | 15 | 2 | 2 |
| **Total** | | | | **140** | **118** | **19** | **3** |

Cobertura: as **99 regras de negócio** `BR-*` e os **27 casos de uso** `UC01–UC27` aparecem em pelo menos uma história (tabelas em [requirements-index.md](requirements-index.md) e [use-cases-and-tests.md](use-cases-and-tests.md)).

---

## Épico AUTH — Conta e acesso (Auth & Access)

Domínio: **auth** · Features: **F01**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-AUTH-01` | Cadastro escolhendo um papel público | Must | `BR-USER-02`, `BR-RBAC-04` | UC01 | F01 | ✅ |
| `US-AUTH-02` | Validação dos campos do cadastro | Must | `BR-USER-02` | UC01 | F01 | ✅ |
| `US-AUTH-03` | Um e-mail, uma conta, um papel | Must | `BR-USER-01`, `BR-USER-02` | UC01, UC03 | F01 | ✅ |
| `US-AUTH-04` | Login com sessão persistente | Must | `BR-USER-03` | UC02 | F01 | ✅ |
| `US-AUTH-05` | Mensagem única para credenciais inválidas | Must | `BR-USER-03`, `BR-SEC-09` | UC02 | F01 | ✅ |
| `US-AUTH-06` | Logout | Must | `BR-USER-03` | UC02 | F01 | ✅ |
| `US-AUTH-07` | Sem recuperação de senha | Should | `BR-USER-04` | UC02 | F01 | ✅ |
| `US-AUTH-08` | Áreas restritas exigem login e papel, com destino útil | Must | `BR-USER-03` | UC03 | F01 | ✅ |
| `US-AUTH-09` | Autorização por permissão no servidor | Must | `BR-RBAC-01`, `BR-RBAC-02`, `BR-RBAC-05`, `BR-RBAC-07`, `BR-USER-01` | UC03 | F01 | ✅ |
| `US-AUTH-10` | Interface adaptada às permissões | Should | `BR-RBAC-06` | UC03 | F01 | ✅ |
| `US-AUTH-11` | Papéis e permissões como dados | Should | `BR-RBAC-02`, `BR-RBAC-03`, `BR-RBAC-08` | UC03 | F01 | ✅ |
| `US-AUTH-12` | Login só ao dar o lance, com retorno ao lote | Must | `BR-BID-05`, `BR-USER-03` | UC11, UC02 | F01, F07 | ✅ |

### US-AUTH-01 · Cadastro escolhendo um papel público

**Como** visitante **quero** me cadastrar informando nome de exibição, e-mail, senha e um papel liberado para cadastro público **para** ter uma conta e poder participar como licitante ou leiloeiro.

- **Prioridade:** Must
- **Regras:** `BR-USER-02`, `BR-RBAC-04`
- **Casos de uso:** UC01
- **Features:** F01

**Critérios de aceite**

- **Dado** os papéis `bidder` e `auctioneer` estão marcados com publicSignup, **quando** o visitante abre a tela de cadastro, **então** ele vê os dois papéis para escolher e nenhum outro.
- **Dado** nome "Ana Souza", e-mail `ana@example.com`, senha de 8 caracteres e papel `bidder`, **quando** o visitante envia o formulário, **então** a conta é criada (201), a sessão é iniciada e a pessoa vai ao destino de origem ou à Home.
- **Dado** um papel com publicSignup desligado, **quando** o visitante tenta se cadastrar com ele, **então** o cadastro é recusado e nenhuma conta é criada.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-02 · Validação dos campos do cadastro

**Como** visitante **quero** receber mensagens claras por campo quando o cadastro tem erro **para** corrigir o formulário sem adivinhar o problema.

- **Prioridade:** Must
- **Regras:** `BR-USER-02`
- **Casos de uso:** UC01
- **Features:** F01

**Critérios de aceite**

- **Dado** o e-mail `ana@example.com` já cadastrado, **quando** outro visitante tenta se cadastrar com o mesmo e-mail, **então** o servidor responde `EMAIL_ALREADY_REGISTERED` e a tela mostra o erro junto do campo e-mail.
- **Dado** uma senha de 7 caracteres (mínimo 8), **quando** o formulário é enviado, **então** o servidor responde `VALIDATION_FAILED` com o campo senha em `fields` e nenhuma conta é criada.
- **Dado** todos os campos vazios, **quando** o formulário é enviado, **então** `VALIDATION_FAILED` lista nome, e-mail e senha e cada campo exibe seu erro.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-03 · Um e-mail, uma conta, um papel

**Como** visitante **quero** ter exatamente um papel por conta **para** que as responsabilidades de licitante e de leiloeiro nunca se misturem.

- **Prioridade:** Must
- **Regras:** `BR-USER-01`, `BR-USER-02`
- **Casos de uso:** UC01, UC03
- **Features:** F01

**Critérios de aceite**

- **Dado** `ana@example.com` já é `bidder`, **quando** alguém tenta cadastrar o mesmo e-mail como `auctioneer`, **então** `EMAIL_ALREADY_REGISTERED` e a conta original continua com um único papel.
- **Dado** um usuário logado como `auctioneer`, **quando** o front consulta `GET /auth/me`, **então** as permissões retornadas incluem `lot.create` e não incluem `bid.place`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-04 · Login com sessão persistente

**Como** usuário cadastrado **quero** entrar com e-mail e senha e continuar logado ao recarregar a página **para** não precisar autenticar de novo a cada navegação.

- **Prioridade:** Must
- **Regras:** `BR-USER-03`
- **Casos de uso:** UC02
- **Features:** F01

**Critérios de aceite**

- **Dado** e-mail e senha corretos de um licitante, **quando** ele envia o login, **então** a sessão é criada (cookie `session` httpOnly, 7 dias) e o cabeçalho passa a mostrar o nome e o saldo.
- **Dado** um usuário logado, **quando** ele recarrega a página (F5), **então** continua logado, sem novo login.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-05 · Mensagem única para credenciais inválidas

**Como** usuário cadastrado **quero** receber um aviso genérico quando e-mail ou senha estão errados **para** que a tela não revele quais e-mails existem.

- **Prioridade:** Must
- **Regras:** `BR-USER-03`, `BR-SEC-09`
- **Casos de uso:** UC02
- **Features:** F01

**Critérios de aceite**

- **Dado** um e-mail cadastrado e senha errada, **quando** o login é enviado, **então** `INVALID_CREDENTIALS` com mensagem única, sem indicar qual campo está incorreto.
- **Dado** um e-mail inexistente, **quando** o login é enviado, **então** a mesma resposta `INVALID_CREDENTIALS`, idêntica à do caso anterior.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-06 · Logout

**Como** usuário logado **quero** sair da minha conta **para** encerrar a sessão com segurança.

- **Prioridade:** Must
- **Regras:** `BR-USER-03`
- **Casos de uso:** UC02
- **Features:** F01

**Critérios de aceite**

- **Dado** um usuário logado, **quando** ele aciona Sair, **então** a sessão é encerrada, o menu volta ao estado de visitante e `GET /auth/me` retorna `user: null`.
- **Dado** a sessão encerrada, **quando** ele tenta abrir `/carteira` pelo histórico do navegador, **então** é levado ao login.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-07 · Sem recuperação de senha

**Como** avaliador **quero** ver que o produto não oferece recuperação de senha **para** confirmar que a decisão do enunciado foi respeitada.

- **Prioridade:** Should
- **Regras:** `BR-USER-04`
- **Casos de uso:** UC02
- **Features:** F01

**Critérios de aceite**

- **Dado** a tela de login, **quando** ela é exibida, **então** não existe link nem rota de "esqueci minha senha".
- **Dado** a lista de rotas da API, **quando** ela é consultada, **então** não existe operação de redefinição de senha.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-08 · Áreas restritas exigem login e papel, com destino útil

**Como** visitante **quero** ser guiado ao login ou a uma página útil quando tento abrir uma área restrita **para** entender por que não posso acessar e saber o que fazer.

- **Prioridade:** Must
- **Regras:** `BR-USER-03`
- **Casos de uso:** UC03
- **Features:** F01

**Critérios de aceite**

- **Dado** um visitante sem sessão, **quando** ele abre `/carteira` ou `/painel`, **então** é levado ao login e, após entrar, volta à página que pediu.
- **Dado** um licitante logado, **quando** ele abre `/painel`, **então** vê a mensagem de que o perfil não pode acessar a área e um link para uma página útil (Home ou vitrine).
- **Dado** um leiloeiro logado, **quando** ele abre `/carteira`, **então** vê a mesma mensagem de acesso indevido e não vê dados de carteira.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-09 · Autorização por permissão no servidor

**Como** avaliador **quero** que toda ação seja protegida por permissão e não pelo nome do papel **para** garantir a separação licitante x leiloeiro de forma extensível.

- **Prioridade:** Must
- **Regras:** `BR-RBAC-01`, `BR-RBAC-02`, `BR-RBAC-05`, `BR-RBAC-07`, `BR-USER-01`
- **Casos de uso:** UC03
- **Features:** F01

**Critérios de aceite**

- **Dado** um licitante com sessão válida, **quando** ele chama `POST /lots` (exige `lot.create`), **então** recebe 403 `FORBIDDEN` cuja mensagem diz qual ação não é permitida.
- **Dado** um visitante sem sessão, **quando** ele chama `GET /wallet` (exige `wallet.view`), **então** recebe 401 `AUTH_REQUIRED`.
- **Dado** um leiloeiro com sessão válida, **quando** ele chama `POST /lots/:id/bids`, **então** o lance é recusado e nada é gravado.
- **Dado** o código da API, **quando** é inspecionado, **então** nenhuma verificação compara nomes de papel; apenas `@RequirePermission` / `@RequireLogin`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-10 · Interface adaptada às permissões

**Como** usuário logado **quero** ver somente os menus a que meu papel dá direito **para** navegar sem encontrar telas que não posso usar.

- **Prioridade:** Should
- **Regras:** `BR-RBAC-06`
- **Casos de uso:** UC03
- **Features:** F01

**Critérios de aceite**

- **Dado** um licitante logado, **quando** o cabeçalho é exibido, **então** mostra Carteira e Meus arremates e não mostra Painel nem Novo lote.
- **Dado** um leiloeiro logado, **quando** o cabeçalho é exibido, **então** mostra Painel e Novo lote e não mostra Carteira nem campo de lance.
- **Dado** um menu escondido na interface, **quando** a rota correspondente é chamada diretamente, **então** o servidor confere a permissão de novo e recusa.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-11 · Papéis e permissões como dados

**Como** avaliador **quero** poder criar novos papéis e permissões sem alterar as ações existentes **para** comprovar que o controle de acesso é extensível.

- **Prioridade:** Should
- **Regras:** `BR-RBAC-02`, `BR-RBAC-03`, `BR-RBAC-08`
- **Casos de uso:** UC03
- **Features:** F01

**Critérios de aceite**

- **Dado** as tabelas Role, Permission e RolePermission, **quando** o seed sobe pela primeira vez, **então** os papéis iniciais `bidder` e `auctioneer` são criados como dados, com suas permissões.
- **Dado** um novo papel `observer` com a permissão `lot.view_own` inserido por script ou dado inicial, **quando** um usuário com esse papel chama `GET /lots/mine`, **então** a chamada é aceita sem alteração de código das ações existentes.
- **Dado** o produto, **quando** é inspecionado, **então** não existe tela administrativa de papéis (decisão atual).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUTH-12 · Login só ao dar o lance, com retorno ao lote

**Como** visitante **quero** navegar livremente e só ser pedido o login quando eu tento dar um lance **para** explorar a vitrine e as salas sem fricção.

- **Prioridade:** Must
- **Regras:** `BR-BID-05`, `BR-USER-03`
- **Casos de uso:** UC11, UC02
- **Features:** F01, F07

**Critérios de aceite**

- **Dado** um visitante na sala de um lote com campo de lance ativo, **quando** ele digita R$ 120,00 e aciona "Entrar para dar lance", **então** é levado ao login.
- **Dado** o login concluído com sucesso, **quando** a autenticação termina, **então** ele volta à mesma sala com o valor R$ 120,00 ainda preenchido, sem lance enviado automaticamente.
- **Dado** um visitante sem sessão, **quando** ele navega pela vitrine, sala, auditoria e comprovante, **então** nenhum login é pedido.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico WAL — Carteira (Payments / Wallet)

Domínio: **payments** · Features: **F02**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-WAL-01` | Ver saldo total, comprometido e disponível | Must | `BR-WALLET-01` | UC05 | F02 | ✅ |
| `US-WAL-02` | Depósito simulado | Must | `BR-WALLET-02`, `BR-WALLET-07` | UC04, UC05 | F02 | ✅ |
| `US-WAL-03` | Recusa de depósito inválido | Must | `BR-WALLET-02` | UC04 | F02 | ✅ |
| `US-WAL-04` | Valor comprometido ao liderar | Must | `BR-WALLET-03` | UC05, UC13 | F02, F06 | ✅ |
| `US-WAL-05` | Liberação imediata ao ser superado | Must | `BR-WALLET-04` | UC05, UC13 | F02, F06 | ✅ |
| `US-WAL-06` | Lance só aceito se o valor integral couber no disponível | Must | `BR-WALLET-05`, `BR-BID-07` | UC12 | F02, F06 | ✅ |
| `US-WAL-07` | Saldo nunca negativo, mesmo com lances simultâneos | Must | `BR-WALLET-06`, `BR-BID-08` | UC13, UC12 | F02, F06 | ✅ |
| `US-WAL-08` | Extrato de movimentos | Must | `BR-WALLET-07` | UC05 | F02 | ✅ |
| `US-WAL-09` | Depósito idempotente | Should | `BR-WALLET-02` | UC04 | F02 | ✅ |

### US-WAL-01 · Ver saldo total, comprometido e disponível

**Como** licitante **quero** ver na carteira os saldos total, comprometido e disponível **para** saber quanto posso usar em novos lances.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-01`
- **Casos de uso:** UC05
- **Features:** F02

**Critérios de aceite**

- **Dado** total R$ 500,00 e comprometido R$ 200,00, **quando** o licitante abre a carteira, **então** o disponível exibido é R$ 300,00 (total − comprometido).
- **Dado** um licitante recém-cadastrado, **quando** ele abre a carteira, **então** vê total R$ 0,00, comprometido R$ 0,00 e disponível R$ 0,00.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-02 · Depósito simulado

**Como** licitante **quero** depositar um valor simulado na minha carteira **para** ter saldo para dar lances sem pagamento real.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-02`, `BR-WALLET-07`
- **Casos de uso:** UC04, UC05
- **Features:** F02

**Critérios de aceite**

- **Dado** carteira com 0/0/0, **quando** o licitante deposita R$ 500,00, **então** total R$ 500,00, comprometido R$ 0,00, disponível R$ 500,00 imediatamente, sem passar por pagamento.
- **Dado** o depósito concluído, **quando** o extrato é aberto, **então** existe uma linha do tipo depósito, com data e valor R$ 500,00.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-03 · Recusa de depósito inválido

**Como** licitante **quero** ser avisado quando o valor do depósito é inválido **para** corrigir o valor antes de tentar de novo.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-02`
- **Casos de uso:** UC04
- **Features:** F02

**Critérios de aceite**

- **Dado** carteira com total R$ 500,00, **quando** o licitante tenta depositar R$ 0,00, **então** `DEPOSIT_INVALID_AMOUNT` junto do campo e o total continua R$ 500,00.
- **Dado** a mesma carteira, **quando** ele tenta depositar R$ -10,00, **então** `DEPOSIT_INVALID_AMOUNT` e nenhum lançamento no extrato.
- **Dado** a mesma carteira, **quando** ele tenta depositar R$ 10,005 (3 casas decimais), **então** `DEPOSIT_INVALID_AMOUNT` e nenhum lançamento no extrato.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-04 · Valor comprometido ao liderar

**Como** licitante **quero** que o valor do meu lance líder fique comprometido **para** garantir que ele possa ser pago se eu vencer.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-03`
- **Casos de uso:** UC05, UC13
- **Features:** F02, F06

**Critérios de aceite**

- **Dado** carteira 500/0/500, **quando** o licitante lidera um lote com lance de R$ 200,00, **então** a carteira passa a 500/200/300.
- **Dado** o mesmo licitante, **quando** abre o extrato, **então** há uma linha de comprometimento de R$ 200,00 com o título do lote.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-05 · Liberação imediata ao ser superado

**Como** licitante **quero** que o valor volte ao disponível assim que alguém cobre o meu lance **para** usar o saldo em outros lotes.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-04`
- **Casos de uso:** UC05, UC13
- **Features:** F02, F06

**Critérios de aceite**

- **Dado** A lidera com R$ 200,00 e carteira 500/200/300, **quando** B cobre com R$ 210,00, **então** a carteira de A volta a 500/0/500 na mesma operação do lance de B.
- **Dado** A foi superado, **quando** A abre o extrato, **então** há uma linha de liberação de R$ 200,00.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-06 · Lance só aceito se o valor integral couber no disponível

**Como** licitante **quero** ser impedido de dar um lance maior que meu saldo disponível **para** nunca assumir uma dívida que não posso pagar.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-05`, `BR-BID-07`
- **Casos de uso:** UC12
- **Features:** F02, F06

**Critérios de aceite**

- **Dado** A com disponível R$ 100,00 e lote com lance atual R$ 100,00 de B (incremento 10), **quando** A tenta dar R$ 120,00, **então** `BID_INSUFFICIENT_BALANCE` com `availableCents` 10000 e `missingCents` 2000, sem alterar saldo nem histórico.
- **Dado** A lidera um lote com R$ 100,00 (total R$ 150,00) e é superada por B com R$ 110,00, **quando** A volta a dar R$ 120,00 no mesmo lote, **então** o lance é aceito, pois os R$ 100,00 liberados contam como disponível (R$ 150,00).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-07 · Saldo nunca negativo, mesmo com lances simultâneos

**Como** licitante **quero** que meu saldo nunca fique negativo se eu der lances em lotes diferentes ao mesmo tempo **para** ter a garantia de que não vou comprometer mais do que tenho.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-06`, `BR-BID-08`
- **Casos de uso:** UC13, UC12
- **Features:** F02, F06

**Critérios de aceite**

- **Dado** A com total R$ 150,00 disponível e dois lotes com lance inicial R$ 100,00, **quando** A envia os dois lances de R$ 100,00 ao mesmo tempo, **então** apenas um é aceito e o outro recebe `BID_INSUFFICIENT_BALANCE`.
- **Dado** após o cenário anterior, **quando** a carteira é consultada, **então** total R$ 150,00, comprometido R$ 100,00 e disponível R$ 50,00; nenhum valor é negativo.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-08 · Extrato de movimentos

**Como** licitante **quero** consultar um extrato com todos os movimentos da carteira **para** entender de onde vem cada saldo.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-07`
- **Casos de uso:** UC05
- **Features:** F02

**Critérios de aceite**

- **Dado** um licitante que depositou, liderou, foi superado e arrematou outro lote, **quando** ele abre o extrato, **então** vê linhas de depósito, comprometimento, liberação e débito de arremate, cada uma com data, tipo e valor.
- **Dado** o extrato com mais de 12 itens, **quando** ele navega, **então** a lista é paginada (12 por página).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-WAL-09 · Depósito idempotente

**Como** licitante **quero** que um reenvio acidental do depósito não credite duas vezes **para** evitar saldo duplicado por duplo clique ou nova tentativa.

- **Prioridade:** Should
- **Regras:** `BR-WALLET-02`
- **Casos de uso:** UC04
- **Features:** F02

**Critérios de aceite**

- **Dado** um depósito de R$ 100,00 com `idempotencyKey` K1 já processado, **quando** o mesmo pedido com K1 é reenviado, **então** a resposta é a mesma carteira e o total sobe apenas R$ 100,00.
- **Dado** duas requisições com chaves diferentes, **quando** ambas são enviadas, **então** os dois depósitos são creditados.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico CAT — Catálogo externo (Catalog)

Domínio: **catalog** · Features: **F03**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-CAT-01` | Buscar itens colecionáveis na API pública | Must | `BR-EXT-01` | UC06 | F03 | ✅ |
| `US-CAT-02` | Busca com pausa de digitação e reaproveitamento | Should | `BR-EXT-05` | UC06 | F03 | ✅ |
| `US-CAT-03` | Estados da busca: carregando, vazio, sem título, sem imagem | Must | `BR-EXT-04` | UC06 | F03 | ✅ |
| `US-CAT-04` | Busca com a API fora do ar | Must | `BR-EXT-03`, `BR-EXT-02` | UC06, UC20 | F03 | ✅ |
| `US-CAT-05` | Limite de requisições da API | Should | `BR-EXT-03` | UC06 | F03 | ✅ |
| `US-CAT-06` | Item "Em leilão" na busca | Must | `BR-LOT-10` | UC06, UC07 | F03, F04 | ✅ |
| `US-CAT-07` | Fonte e créditos do item | Should | `BR-EXT-06` | UC17 | F03, F07 | ✅ |
| `US-CAT-08` | Imagem com alternativa | Must | `BR-EXT-04` | UC20, UC17 | F03, F05, F07 | ✅ |
| `US-CAT-09` | Cópia do item guardada no lote | Must | `BR-LOT-01`, `BR-EXT-02` | UC20, UC07 | F03, F04 | ✅ |
| `US-CAT-10` | Item que some ao criar o lote | Should | `BR-EXT-03`, `BR-LOT-01` | UC07, UC20 | F03, F04 | ✅ |

### US-CAT-01 · Buscar itens colecionáveis na API pública

**Como** leiloeiro **quero** buscar cartas pelo nome na API pública Scryfall **para** escolher o item que vai virar um lote.

- **Prioridade:** Must
- **Regras:** `BR-EXT-01`
- **Casos de uso:** UC06
- **Features:** F03

**Critérios de aceite**

- **Dado** a busca do painel, **quando** o leiloeiro digita "Black Lotus", **então** os resultados vêm normalizados (título, imagem, coleção, fonte) e só de itens da API pública escolhida.
- **Dado** a busca, **quando** é exibida, **então** somente usuários com a permissão `catalog.search` conseguem usá-la.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-02 · Busca com pausa de digitação e reaproveitamento

**Como** leiloeiro **quero** que a busca dispare só depois que eu paro de digitar e reaproveite resultados recentes **para** evitar chamadas desnecessárias e atingir menos o limite da API.

- **Prioridade:** Should
- **Regras:** `BR-EXT-05`
- **Casos de uso:** UC06
- **Features:** F03

**Critérios de aceite**

- **Dado** o leiloeiro digitando "bla" e depois "black lotus" em sequência rápida, **quando** a digitação para, **então** apenas uma busca é disparada.
- **Dado** a busca "black lotus" feita há instantes, **quando** o mesmo termo é buscado de novo, **então** a resposta vem do cache (`fromCache: true`) sem nova chamada externa.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-03 · Estados da busca: carregando, vazio, sem título, sem imagem

**Como** leiloeiro **quero** ver estados claros durante e depois da busca **para** saber o que está acontecendo mesmo quando não há resultados ou há dados incompletos.

- **Prioridade:** Must
- **Regras:** `BR-EXT-04`
- **Casos de uso:** UC06
- **Features:** F03

**Critérios de aceite**

- **Dado** uma busca em andamento, **quando** a resposta ainda não chegou, **então** a tela mostra o estado de carregamento.
- **Dado** um termo sem correspondência, **quando** a busca termina, **então** a tela mostra o estado vazio, sem erro.
- **Dado** um item sem imagem ou sem título no modo simulado `no_image` / `no_title`, **quando** ele aparece nos resultados, **então** a imagem padrão é usada e o título tem alternativa legível, sem quebrar a lista.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-04 · Busca com a API fora do ar

**Como** leiloeiro **quero** ser avisado que a busca está indisponível e poder escolher itens já consultados **para** continuar criando lotes mesmo com a API externa instável.

- **Prioridade:** Must
- **Regras:** `BR-EXT-03`, `BR-EXT-02`
- **Casos de uso:** UC06, UC20
- **Features:** F03

**Critérios de aceite**

- **Dado** a API externa fora do ar (modo `down`), **quando** o leiloeiro faz uma busca, **então** `SEARCH_UNAVAILABLE` com `recent[]` e o painel exibe o aviso âmbar e os itens marcados como "Da consulta anterior".
- **Dado** o mesmo cenário, **quando** o usuário navega para vitrine, sala, carteira, auditoria e comprovante, **então** tudo funciona normalmente, sem aviso.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-05 · Limite de requisições da API

**Como** leiloeiro **quero** ser avisado quando atingi o limite de buscas **para** saber quanto tempo esperar.

- **Prioridade:** Should
- **Regras:** `BR-EXT-03`
- **Casos de uso:** UC06
- **Features:** F03

**Critérios de aceite**

- **Dado** a API externa em modo `rate_limited`, **quando** o leiloeiro faz uma busca, **então** `SEARCH_RATE_LIMITED` com `retryAfterSec` e a tela mostra o tempo de espera.
- **Dado** o mesmo cenário, **quando** o leiloeiro abre uma sala ou carteira, **então** nada é afetado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-06 · Item "Em leilão" na busca

**Como** leiloeiro **quero** ver quais itens já estão em lote Agendado ou Ao vivo **para** não tentar criar um lote que seria recusado.

- **Prioridade:** Must
- **Regras:** `BR-LOT-10`
- **Casos de uso:** UC06, UC07
- **Features:** F03, F04

**Critérios de aceite**

- **Dado** o item Scryfall X em um lote Ao vivo, **quando** ele aparece nos resultados da busca, **então** está marcado como "Em leilão" e não pode ser selecionado.
- **Dado** o lote do item X foi encerrado ou cancelado, **quando** a busca é repetida, **então** o item volta a ser selecionável.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-07 · Fonte e créditos do item

**Como** visitante **quero** ver de onde veio o item e seus créditos **para** confiar na origem das informações.

- **Prioridade:** Should
- **Regras:** `BR-EXT-06`
- **Casos de uso:** UC17
- **Features:** F03, F07

**Critérios de aceite**

- **Dado** um lote criado a partir de Scryfall, **quando** a sala do lote é aberta, **então** a fonte (Scryfall) e os créditos aparecem junto ao item.
- **Dado** o comprovante do lote, **quando** é aberto, **então** a origem do item também é exibida.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-08 · Imagem com alternativa

**Como** visitante **quero** ver uma imagem padrão quando a imagem do item não carrega **para** manter a interface íntegra mesmo com o endereço externo fora.

- **Prioridade:** Must
- **Regras:** `BR-EXT-04`
- **Casos de uso:** UC20, UC17
- **Features:** F03, F05, F07

**Critérios de aceite**

- **Dado** o endereço externo da imagem do item falha, **quando** o cartão da vitrine, a sala ou o comprovante é exibido, **então** a imagem padrão aparece e o layout não quebra.
- **Dado** a imagem padrão exibida, **quando** o usuário a visualiza, **então** o texto alternativo descreve o item pelo título.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-09 · Cópia do item guardada no lote

**Como** leiloeiro **quero** que o lote guarde uma cópia completa do item **para** que vitrine, sala, auditoria e comprovante não dependam da API externa.

- **Prioridade:** Must
- **Regras:** `BR-LOT-01`, `BR-EXT-02`
- **Casos de uso:** UC20, UC07
- **Features:** F03, F04

**Critérios de aceite**

- **Dado** um lote criado com o item "Black Lotus", **quando** o lote é lido do banco, **então** título, imagem, atributos e origem foram copiados na criação.
- **Dado** a API externa em modo `down` e o item removido na origem, **quando** a vitrine e a sala do lote são abertas, **então** continuam mostrando os dados guardados.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-CAT-10 · Item que some ao criar o lote

**Como** leiloeiro **quero** ser avisado se o item deixou de existir na origem ao publicar **para** não criar um lote sem dados válidos.

- **Prioridade:** Should
- **Regras:** `BR-EXT-03`, `BR-LOT-01`
- **Casos de uso:** UC07, UC20
- **Features:** F03, F04

**Critérios de aceite**

- **Dado** o item escolhido removido da origem (`missingIds`), **quando** o leiloeiro publica o lote e a cópia ainda não foi consultada, **então** `ITEM_UNAVAILABLE` e nenhum lote é criado.
- **Dado** o mesmo item disponível no cache de consultados, **quando** o leiloeiro publica, **então** o lote é criado com a cópia em cache.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico LOT — Lotes e vitrine (Lots & Showcase)

Domínio: **auctions** · Features: **F04, F05**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-LOT-01` | Criar lote a partir de um item | Must | `BR-LOT-01`, `BR-LOT-02` | UC07 | F04 | ✅ |
| `US-LOT-02` | Validações por campo do lote | Must | `BR-LOT-03` | UC07 | F04 | ✅ |
| `US-LOT-03` | Começar agora ou agendar | Must | `BR-LOT-04`, `BR-LOT-05`, `BR-TIME-05` | UC07 | F04 | ✅ |
| `US-LOT-04` | Revisão antes de publicar, sem edição depois | Must | `BR-LOT-04`, `BR-LOT-09` | UC07 | F04 | ✅ |
| `US-LOT-05` | Início que passa durante o preenchimento | Must | `BR-LOT-03` | UC07 | F04 | ✅ |
| `US-LOT-06` | Um item em apenas um lote ativo | Must | `BR-LOT-10` | UC07 | F04 | ✅ |
| `US-LOT-07` | Transição automática de estados | Must | `BR-LOT-05`, `BR-TIME-05` | UC10, UC15 | F04, F08 | ✅ |
| `US-LOT-08` | Cancelar lote sem lances | Must | `BR-LOT-07` | UC08 | F04 | ✅ |
| `US-LOT-09` | Cancelamento recusado com lances | Must | `BR-LOT-08`, `BR-LOT-07` | UC08, UC23 | F04 | ✅ |
| `US-LOT-10` | Cancelamento de lote de outro leiloeiro ou já encerrado | Must | `BR-LOT-07` | UC08 | F04 | ✅ |
| `US-LOT-11` | Cancelamento e primeiro lance simultâneos | Must | `BR-LOT-11`, `BR-BID-08` | UC08 | F04, F06 | ✅ |
| `US-LOT-12` | Lote cancelado fora da vitrine e página por link direto | Must | `BR-LOT-06` | UC08, UC10 | F05 | ✅ |
| `US-LOT-13` | Painel do leiloeiro: meus lotes por estado | Must | `BR-LOT-05`, `BR-RBAC-01` | UC09 | F04 | ✅ |
| `US-LOT-14` | Vitrine com abas e ordens | Must | `BR-LOT-05`, `BR-LOT-06` | UC10 | F05 | ✅ |
| `US-LOT-15` | Paginação e estados vazios da vitrine | Must | `BR-LOT-06` | UC10 | F05 | ✅ |
| `US-LOT-16` | Atualização periódica da vitrine | Must | `BR-PERF-04`, `BR-LOT-05` | UC10 | F05 | ✅ |
| `US-LOT-17` | Home com lote em destaque | Should | `BR-LOT-05`, `BR-LOT-06` | UC10 | F05 | ✅ |
| `US-LOT-18` | Busca e filtros na vitrine (opcional O1) | Could | `BR-LOT-05` | UC24 | F05 | ✅ |

### US-LOT-01 · Criar lote a partir de um item

**Como** leiloeiro **quero** informar item, lance inicial, incremento mínimo, início e fim para criar um lote **para** colocar o item em leilão.

- **Prioridade:** Must
- **Regras:** `BR-LOT-01`, `BR-LOT-02`
- **Casos de uso:** UC07
- **Features:** F04

**Critérios de aceite**

- **Dado** item "Black Lotus" selecionado, lance inicial R$ 100,00, incremento R$ 10,00, início agora e fim em 30 minutos, **quando** o leiloeiro publica, **então** o lote é criado (201) no estado Ao vivo com a cópia completa do item.
- **Dado** o formulário sem item ou sem algum campo obrigatório, **quando** o leiloeiro tenta publicar, **então** `VALIDATION_FAILED` indica cada campo faltante.
- **Dado** o campo descrição preenchido ou não, **quando** o lote é criado, **então** a descrição é opcional e não bloqueia a criação.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-02 · Validações por campo do lote

**Como** leiloeiro **quero** receber o erro junto do campo quando as condições do lote são inválidas **para** corrigir exatamente o que está errado.

- **Prioridade:** Must
- **Regras:** `BR-LOT-03`
- **Casos de uso:** UC07
- **Features:** F04

**Critérios de aceite**

- **Dado** lance inicial R$ 0,00 ou incremento R$ 0,00, **quando** o formulário é enviado, **então** `VALIDATION_FAILED` com o campo correspondente em `fields`.
- **Dado** fim anterior ou igual ao início, **quando** o formulário é enviado, **então** `VALIDATION_FAILED` no campo fim.
- **Dado** duração de 4 minutos (mínimo 5), **quando** o formulário é enviado, **então** `VALIDATION_FAILED` informando a duração mínima de 5 minutos.
- **Dado** início 10 minutos no passado, **quando** o formulário é enviado, **então** `VALIDATION_FAILED` no campo início; "agora" abre na hora e não é considerado passado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-03 · Começar agora ou agendar

**Como** leiloeiro **quero** escolher entre começar agora ou agendar data e hora **para** controlar quando o leilão abre, sem rascunho.

- **Prioridade:** Must
- **Regras:** `BR-LOT-04`, `BR-LOT-05`, `BR-TIME-05`
- **Casos de uso:** UC07
- **Features:** F04

**Critérios de aceite**

- **Dado** a opção "Começar agora", **quando** o lote é publicado, **então** ele nasce Ao vivo imediatamente.
- **Dado** a opção "Agendar" para daqui a 1 hora, **quando** o lote é publicado, **então** ele nasce Agendado e abre sozinho no horário, sem ninguém conectado.
- **Dado** a tela de condições, **quando** o horário é exibido, **então** o fuso do leiloeiro aparece de forma explícita.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-04 · Revisão antes de publicar, sem edição depois

**Como** leiloeiro **quero** revisar um resumo do lote com aviso de que não poderá ser editado **para** publicar com segurança.

- **Prioridade:** Must
- **Regras:** `BR-LOT-04`, `BR-LOT-09`
- **Casos de uso:** UC07
- **Features:** F04

**Critérios de aceite**

- **Dado** os dados preenchidos, **quando** o leiloeiro avança para a revisão, **então** vê o resumo com horários e fuso explícitos e o aviso de que, depois de publicado, o lote não pode ser editado.
- **Dado** um lote já publicado, **quando** o leiloeiro procura editar, **então** não existe ação de edição e a API não oferece operação de atualização do lote.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-05 · Início que passa durante o preenchimento

**Como** leiloeiro **quero** ser avisado se o horário de início passou enquanto eu preenchia **para** não publicar um lote com início no passado.

- **Prioridade:** Must
- **Regras:** `BR-LOT-03`
- **Casos de uso:** UC07
- **Features:** F04

**Critérios de aceite**

- **Dado** início agendado para 14:00 e a tela de revisão aberta às 13:59, **quando** o relógio passa de 14:00 e o leiloeiro publica, **então** a publicação é recusada com explicação de que o início já passou e o lote não é criado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-06 · Um item em apenas um lote ativo

**Como** leiloeiro **quero** que o mesmo item não possa estar em dois lotes Agendados ou Ao vivo **para** evitar leilões duplicados do mesmo item.

- **Prioridade:** Must
- **Regras:** `BR-LOT-10`
- **Casos de uso:** UC07
- **Features:** F04

**Critérios de aceite**

- **Dado** o item X (fonte + id) em um lote Agendado, **quando** outro leiloeiro tenta criar um lote com o item X, **então** `LOT_ITEM_ALREADY_AUCTIONED` e nenhum segundo lote é criado.
- **Dado** dois leiloeiros publicando o item X no mesmo instante, **quando** ambas as criações chegam juntas, **então** exatamente um lote é criado (verificação e criação indivisíveis, com índice único parcial no banco).
- **Dado** o lote do item X encerrado ou cancelado, **quando** um novo lote com X é criado, **então** a criação é aceita.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-07 · Transição automática de estados

**Como** leiloeiro **quero** que o lote mude de Agendado para Ao vivo e depois Encerrado sozinho **para** não depender de ação manual nem de alguém conectado.

- **Prioridade:** Must
- **Regras:** `BR-LOT-05`, `BR-TIME-05`
- **Casos de uso:** UC10, UC15
- **Features:** F04, F08

**Critérios de aceite**

- **Dado** lote Agendado com início às 14:00, **quando** o relógio do servidor chega às 14:00, **então** o lote passa a Ao vivo e o evento de abertura é emitido.
- **Dado** lote Ao vivo com fim vigente às 15:00, **quando** o relógio chega às 15:00, **então** o lote passa a Encerrado (fim exclusivo).
- **Dado** qualquer estado, **quando** `lotState` é avaliado, **então** Cancelado prevalece sobre os demais.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-08 · Cancelar lote sem lances

**Como** leiloeiro **quero** cancelar um lote meu que ainda não recebeu lances **para** retirar um lote publicado por engano.

- **Prioridade:** Must
- **Regras:** `BR-LOT-07`
- **Casos de uso:** UC08
- **Features:** F04

**Critérios de aceite**

- **Dado** meu lote Agendado ou Ao vivo com 0 lances, **quando** eu confirmo o cancelamento no modal, **então** o lote passa a Cancelado, sai da vitrine e o cancelamento entra no histórico auditado.
- **Dado** o modal de cancelamento, **quando** é exibido, **então** mostra o nome do lote e o aviso de que não há volta.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-09 · Cancelamento recusado com lances

**Como** leiloeiro **quero** ser impedido de cancelar um lote que já recebeu lances **para** proteger os licitantes que já comprometeram saldo.

- **Prioridade:** Must
- **Regras:** `BR-LOT-08`, `BR-LOT-07`
- **Casos de uso:** UC08, UC23
- **Features:** F04

**Critérios de aceite**

- **Dado** meu lote com 3 lances, **quando** eu tento cancelar, **então** `LOT_CANCEL_HAS_BIDS` com `bidCount` 3 e o lote continua inalterado.
- **Dado** a lista do painel, **quando** o lote com lances é exibido, **então** a ação Cancelar está desativada com a razão visível.
- **Dado** nenhum estorno por cancelamento, **quando** o requisito é verificado, **então** não existe fluxo de reembolso por cancelamento (opcional O2 descartado).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-10 · Cancelamento de lote de outro leiloeiro ou já encerrado

**Como** leiloeiro **quero** que só o dono possa cancelar e só enquanto o lote não terminou **para** evitar cancelamentos indevidos.

- **Prioridade:** Must
- **Regras:** `BR-LOT-07`
- **Casos de uso:** UC08
- **Features:** F04

**Critérios de aceite**

- **Dado** lote do leiloeiro L1, **quando** o leiloeiro L2 tenta cancelar, **então** `LOT_NOT_OWNED` (403).
- **Dado** lote já Encerrado, **quando** o dono tenta cancelar, **então** `LOT_CANCEL_ENDED` (409).
- **Dado** um id inexistente, **quando** o cancelamento é pedido, **então** `LOT_NOT_FOUND` (404).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-11 · Cancelamento e primeiro lance simultâneos

**Como** leiloeiro **quero** que vença a operação que chegou primeiro quando cancelo e alguém dá o primeiro lance ao mesmo tempo **para** ter um resultado consistente e previsível.

- **Prioridade:** Must
- **Regras:** `BR-LOT-11`, `BR-BID-08`
- **Casos de uso:** UC08
- **Features:** F04, F06

**Critérios de aceite**

- **Dado** o primeiro lance chegando antes do cancelamento, **quando** ambos são processados, **então** o lance é aceito e o cancelamento recebe `LOT_CANCEL_HAS_BIDS`.
- **Dado** o cancelamento chegando antes do primeiro lance, **quando** ambos são processados, **então** o lote é cancelado e o lance recebe `BID_LOT_CANCELLED`, sem mexer em saldo.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-12 · Lote cancelado fora da vitrine e página por link direto

**Como** visitante **quero** não ver lotes cancelados na vitrine, mas entender o que houve pelo link direto **para** não ser enganado por um lote que não existe mais.

- **Prioridade:** Must
- **Regras:** `BR-LOT-06`
- **Casos de uso:** UC08, UC10
- **Features:** F05

**Critérios de aceite**

- **Dado** um lote Cancelado, **quando** a vitrine é listada em qualquer aba, **então** ele não aparece em nenhuma e nem nas contagens.
- **Dado** o link direto `/lotes/:id` do lote cancelado, **quando** é aberto, **então** a sala mostra "lote cancelado" sem formulário de lance.
- **Dado** um id que não existe, **quando** `/lotes/:id` é aberto, **então** aparece "lote não encontrado" (`LOT_NOT_FOUND`).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-13 · Painel do leiloeiro: meus lotes por estado

**Como** leiloeiro **quero** ver a lista dos meus lotes agrupada por estado **para** acompanhar o que está agendado, ao vivo, encerrado ou cancelado.

- **Prioridade:** Must
- **Regras:** `BR-LOT-05`, `BR-RBAC-01`
- **Casos de uso:** UC09
- **Features:** F04

**Critérios de aceite**

- **Dado** um leiloeiro com lotes em todos os estados, **quando** ele abre `/painel`, **então** vê a contagem por estado e a lista filtrável por estado, só dos lotes dele.
- **Dado** um leiloeiro sem lotes, **quando** ele abre `/painel`, **então** vê o estado vazio convidando a criar o primeiro lote.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-14 · Vitrine com abas e ordens

**Como** visitante **quero** ver os lotes organizados em Ao vivo, Agendados e Encerrados, cada um com sua ordem **para** encontrar rapidamente o que me interessa.

- **Prioridade:** Must
- **Regras:** `BR-LOT-05`, `BR-LOT-06`
- **Casos de uso:** UC10
- **Features:** F05

**Critérios de aceite**

- **Dado** 3 lotes Ao vivo com fins em 10, 5 e 20 minutos, **quando** a aba Ao vivo é aberta, **então** a ordem é 5, 10, 20 minutos (fim mais próximo primeiro).
- **Dado** lotes Agendados, **quando** a aba Agendados é aberta, **então** a ordem é do início mais próximo ao mais distante.
- **Dado** lotes Encerrados, **quando** a aba Encerrados é aberta, **então** a ordem é do mais recente ao mais antigo e cada cartão mostra o resultado (arrematado por pseudônimo e valor, ou sem lances).
- **Dado** as três abas, **quando** são exibidas, **então** cada uma mostra a contagem de lotes.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-15 · Paginação e estados vazios da vitrine

**Como** visitante **quero** navegar por páginas e ver mensagens quando não há lotes **para** não me perder em listas longas.

- **Prioridade:** Must
- **Regras:** `BR-LOT-06`
- **Casos de uso:** UC10
- **Features:** F05

**Critérios de aceite**

- **Dado** mais de 12 lotes Ao vivo, **quando** a aba Ao vivo é aberta, **então** a primeira página traz 12 e a navegação leva às demais.
- **Dado** uma aba sem lotes, **quando** ela é exibida, **então** aparece o estado vazio dessa aba.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-16 · Atualização periódica da vitrine

**Como** visitante **quero** que os cartões da vitrine se atualizem sozinhos **para** ver valores novos e lotes mudando de aba sem recarregar.

- **Prioridade:** Must
- **Regras:** `BR-PERF-04`, `BR-LOT-05`
- **Casos de uso:** UC10
- **Features:** F05

**Critérios de aceite**

- **Dado** a vitrine aberta, **quando** passam 10 s (`SHOWCASE_POLL_MS`) e um lance é dado, **então** o lance atual e o número de lances do cartão são atualizados sem recarregar.
- **Dado** um lote Agendado cujo início chega, **quando** a atualização seguinte ocorre, **então** o cartão sai de Agendados e aparece em Ao vivo.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-17 · Home com lote em destaque

**Como** visitante **quero** ver na Home o lote Ao vivo com fim mais próximo e as seções da vitrine **para** começar pelo que está mais perto de acabar.

- **Prioridade:** Should
- **Regras:** `BR-LOT-05`, `BR-LOT-06`
- **Casos de uso:** UC10
- **Features:** F05

**Critérios de aceite**

- **Dado** lotes Ao vivo com fins diferentes, **quando** a Home é aberta, **então** o destaque é o lote com fim mais próximo, com "Dar lance" e "Ver detalhes" levando à sala.
- **Dado** nenhum lote Ao vivo, **quando** a Home é aberta, **então** a seção mostra o estado vazio e o restante da página funciona.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-LOT-18 · Busca e filtros na vitrine (opcional O1)

**Como** visitante **quero** buscar por texto e filtrar por preço e tempo restante **para** achar lotes específicos.

- **Prioridade:** Could
- **Regras:** `BR-LOT-05`
- **Casos de uso:** UC24
- **Features:** F05

**Critérios de aceite**

- **Dado** lotes com lances atuais de R$ 100,00 a R$ 5.000,00, **quando** o filtro de preço 100–500 é aplicado, **então** só lotes dentro da faixa aparecem e `counts` reflete o filtro.
- **Dado** lotes com fins variados, **quando** o filtro "termina em até 15 min" é aplicado, **então** só lotes que terminam em até 15 minutos aparecem.
- **Dado** o termo "lotus" digitado, **quando** a busca é aplicada, **então** só lotes cujo título corresponde aparecem; sem resultado mostra estado vazio.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico BID — Lances e prorrogação (Bidding & Anti-sniping)

Domínio: **auctions** · Features: **F06**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-BID-01` | Dar o primeiro lance em lote ao vivo | Must | `BR-BID-01`, `BR-BID-02`, `BR-BID-10` | UC12 | F06 | ✅ |
| `US-BID-02` | Primeiro lance deve ser no mínimo o lance inicial | Must | `BR-BID-02`, `BR-BID-07` | UC12 | F06 | ✅ |
| `US-BID-03` | Lances seguintes cobrem o atual mais o incremento | Must | `BR-BID-03`, `BR-BID-07`, `BR-WALLET-04` | UC12, UC13 | F06 | ✅ |
| `US-BID-04` | Líder não cobre o próprio lance | Must | `BR-BID-04`, `BR-BID-07` | UC12, UC13 | F06 | ✅ |
| `US-BID-05` | Só quem tem permissão de lance pode dar lance | Must | `BR-BID-05`, `BR-USER-01`, `BR-RBAC-07` | UC11, UC12, UC03 | F06, F01 | ✅ |
| `US-BID-06` | Recusa por estado do lote | Must | `BR-BID-01`, `BR-BID-07` | UC12 | F06 | ✅ |
| `US-BID-07` | Fim vigente exclusivo, decidido pelo relógio do servidor | Must | `BR-BID-01`, `BR-TIME-04` | UC14, UC12 | F06 | ✅ |
| `US-BID-08` | Valor de lance inválido | Must | `BR-BID-07`, `BR-BID-06` | UC12 | F06 | ✅ |
| `US-BID-09` | Um único motivo de recusa, na ordem definida | Must | `BR-BID-06`, `BR-BID-07` | UC12 | F06 | ✅ |
| `US-BID-10` | Recusa não deixa rastro | Must | `BR-BID-06`, `BR-WALLET-06` | UC12 | F06 | ✅ |
| `US-BID-11` | Lances simultâneos processados um por vez | Must | `BR-BID-08`, `BR-WALLET-06` | UC12, UC13 | F06 | ✅ |
| `US-BID-12` | Reenvio acidental não duplica o lance | Must | `BR-BID-09` | UC12 | F06 | ✅ |
| `US-BID-13` | Número de sequência e horário em cada lance | Must | `BR-BID-10` | UC12, UC18 | F06, F10 | ✅ |
| `US-BID-14` | Posição no ranking de licitantes | Must | `BR-BID-11` | UC13 | F06, F07 | ✅ |
| `US-BID-15` | Prorrogação por lance dentro da janela | Must | `BR-TIME-01` | UC14 | F06 | ✅ |
| `US-BID-16` | Sem prorrogação fora da janela | Must | `BR-TIME-01` | UC14 | F06 | ✅ |
| `US-BID-17` | Limite total de 10 minutos de prorrogação | Must | `BR-TIME-02` | UC14 | F06 | ✅ |
| `US-BID-18` | Prorrogação registrada e avisada | Must | `BR-TIME-03`, `BR-AUD-07` | UC14 | F06, F07, F10 | ✅ |
| `US-BID-19` | Recusas claras na sala, com o valor mantido | Must | `BR-BID-06`, `BR-BID-07` | UC12 | F06, F07 | ✅ |

### US-BID-01 · Dar o primeiro lance em lote ao vivo

**Como** licitante **quero** dar um lance em um lote Ao vivo **para** disputar o item.

- **Prioridade:** Must
- **Regras:** `BR-BID-01`, `BR-BID-02`, `BR-BID-10`
- **Casos de uso:** UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** lote Ao vivo com lance inicial R$ 100,00, incremento R$ 10,00 e A com disponível R$ 500,00, **quando** A dá R$ 100,00, **então** o lance é aceito com `seq` 1 e horário do servidor, A passa a líder e o lance atual é R$ 100,00.
- **Dado** o lance aceito, **quando** a auditoria é consultada, **então** o lance consta no histórico com seu `seq`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-02 · Primeiro lance deve ser no mínimo o lance inicial

**Como** licitante **quero** ser impedido de abrir o lote abaixo do lance inicial **para** respeitar o preço de partida do leiloeiro.

- **Prioridade:** Must
- **Regras:** `BR-BID-02`, `BR-BID-07`
- **Casos de uso:** UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** lote sem lances com lance inicial R$ 100,00, **quando** A dá R$ 90,00, **então** `BID_BELOW_MINIMUM` com `minNextBidCents` 10000 e `currentBidCents` vazio; nada é gravado.
- **Dado** o mesmo lote, **quando** A dá exatamente R$ 100,00, **então** o lance é aceito (limite inclusivo).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-03 · Lances seguintes cobrem o atual mais o incremento

**Como** licitante **quero** cobrir o lance atual com pelo menos o incremento mínimo **para** disputar o lote com regras claras.

- **Prioridade:** Must
- **Regras:** `BR-BID-03`, `BR-BID-07`, `BR-WALLET-04`
- **Casos de uso:** UC12, UC13
- **Features:** F06

**Critérios de aceite**

- **Dado** A lidera com R$ 100,00 e incremento R$ 10,00, **quando** B dá R$ 105,00, **então** `BID_BELOW_MINIMUM` com `minNextBidCents` 11000.
- **Dado** o mesmo lote, **quando** B dá R$ 110,00, **então** o lance é aceito, B passa a líder e o valor de A é liberado ao disponível.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-04 · Líder não cobre o próprio lance

**Como** licitante **quero** ser avisado que já estou ganhando em vez de poder cobrir a mim mesmo **para** evitar comprometer saldo à toa.

- **Prioridade:** Must
- **Regras:** `BR-BID-04`, `BR-BID-07`
- **Casos de uso:** UC12, UC13
- **Features:** F06

**Critérios de aceite**

- **Dado** A lidera com R$ 100,00, **quando** A tenta dar R$ 150,00, **então** `BID_ALREADY_LEADING` com `currentBidCents` 10000 e nada muda.
- **Dado** a sala de A, **quando** ela é exibida, **então** o campo de lance está desativado com explicação.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-05 · Só quem tem permissão de lance pode dar lance

**Como** visitante **quero** ser levado ao login ao tentar dar lance e que leiloeiros não possam dar lances **para** manter a separação entre quem vende e quem compra.

- **Prioridade:** Must
- **Regras:** `BR-BID-05`, `BR-USER-01`, `BR-RBAC-07`
- **Casos de uso:** UC11, UC12, UC03
- **Features:** F06, F01

**Critérios de aceite**

- **Dado** um visitante sem sessão, **quando** ele chama `POST /lots/:id/bids`, **então** recebe 401 `AUTH_REQUIRED` e nenhum lance é gravado.
- **Dado** um leiloeiro logado, **quando** ele tenta dar lance, **então** `BID_AUCTIONEER_NOT_ALLOWED` e nenhum lance é gravado.
- **Dado** um leiloeiro logado, **quando** ele abre a sala de um lote, **então** o formulário de lance não é oferecido.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-06 · Recusa por estado do lote

**Como** licitante **quero** saber por que não posso dar lance quando o lote não está Ao vivo **para** entender se é cedo, tarde ou se o lote foi cancelado.

- **Prioridade:** Must
- **Regras:** `BR-BID-01`, `BR-BID-07`
- **Casos de uso:** UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** lote Agendado com início às 14:00, **quando** A tenta dar lance antes, **então** `BID_LOT_NOT_STARTED` com `startsAt` 14:00.
- **Dado** lote Encerrado, **quando** A tenta dar lance, **então** `BID_LOT_ENDED`.
- **Dado** lote Cancelado, **quando** A tenta dar lance, **então** `BID_LOT_CANCELLED`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-07 · Fim vigente exclusivo, decidido pelo relógio do servidor

**Como** licitante **quero** que um lance recebido no instante exato do fim seja recusado **para** ter uma regra de fechamento inequívoca.

- **Prioridade:** Must
- **Regras:** `BR-BID-01`, `BR-TIME-04`
- **Casos de uso:** UC14, UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** fim vigente às 15:00:00.000 no relógio do servidor, **quando** um lance chega às 14:59:59.999, **então** o lance é aceito.
- **Dado** o mesmo lote, **quando** um lance chega às 15:00:00.000, **então** `BID_LOT_ENDED`.
- **Dado** o relógio do navegador adiantado em 5 minutos, **quando** o lance é enviado, **então** a decisão usa só o relógio do servidor.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-08 · Valor de lance inválido

**Como** licitante **quero** ser avisado quando o valor digitado não é um valor válido **para** corrigir antes de tentar de novo.

- **Prioridade:** Must
- **Regras:** `BR-BID-07`, `BR-BID-06`
- **Casos de uso:** UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** o campo de lance, **quando** o valor é 0, negativo, vazio ou com 3 casas decimais, **então** `BID_INVALID_AMOUNT` e nada é gravado.
- **Dado** um lote encerrado e um valor inválido ao mesmo tempo, **quando** o lance é enviado, **então** `BID_INVALID_AMOUNT` vem antes do motivo de estado do lote (validação do valor é a primeira).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-09 · Um único motivo de recusa, na ordem definida

**Como** licitante **quero** receber sempre um único motivo de recusa, o primeiro que falha na ordem definida **para** não ficar confuso com vários erros.

- **Prioridade:** Must
- **Regras:** `BR-BID-06`, `BR-BID-07`
- **Casos de uso:** UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** a ordem login e papel, estado do lote, já está ganhando, abaixo do mínimo, saldo insuficiente, **quando** um lance viola vários itens (lote encerrado, abaixo do mínimo e sem saldo), **então** o motivo retornado é `BID_LOT_ENDED`.
- **Dado** A lidera, tenta R$ 105,00 com saldo insuficiente, **quando** o lance é enviado, **então** o motivo é `BID_ALREADY_LEADING`, e não os seguintes.
- **Dado** B abaixo do mínimo e sem saldo, **quando** o lance é enviado, **então** o motivo é `BID_BELOW_MINIMUM`, e não saldo insuficiente.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-10 · Recusa não deixa rastro

**Como** licitante **quero** que um lance recusado não altere o histórico nem meu saldo **para** ter certeza de que só lances aceitos contam.

- **Prioridade:** Must
- **Regras:** `BR-BID-06`, `BR-WALLET-06`
- **Casos de uso:** UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** qualquer lance recusado, **quando** o histórico e a carteira são consultados antes e depois, **então** o histórico não ganha linha, a auditoria não ganha evento e a carteira permanece igual.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-11 · Lances simultâneos processados um por vez

**Como** licitante **quero** que dois lances ao mesmo tempo sejam decididos pela ordem de chegada **para** ter um resultado justo e determinístico.

- **Prioridade:** Must
- **Regras:** `BR-BID-08`, `BR-WALLET-06`
- **Casos de uso:** UC12, UC13
- **Features:** F06

**Critérios de aceite**

- **Dado** lote com lance atual R$ 110,00 e incremento R$ 10,00, **quando** B e C enviam R$ 120,00 ao mesmo tempo, **então** só o primeiro a chegar é aceito.
- **Dado** o segundo lance reavaliado, **quando** o novo lance atual é R$ 120,00, **então** ele é recusado com `BID_BELOW_MINIMUM` informando o novo mínimo R$ 130,00.
- **Dado** o processamento, **quando** é inspecionado, **então** o lote é bloqueado (`SELECT … FOR UPDATE`) antes das carteiras, em ordem crescente de `userId`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-12 · Reenvio acidental não duplica o lance

**Como** licitante **quero** que um duplo clique ou reenvio não gere dois lances **para** não comprometer saldo em dobro.

- **Prioridade:** Must
- **Regras:** `BR-BID-09`
- **Casos de uso:** UC12
- **Features:** F06

**Critérios de aceite**

- **Dado** um lance com `idempotencyKey` K1 já aceito, **quando** o mesmo pedido com K1 é reenviado, **então** o resultado original é devolvido e não há segundo lance nem segundo comprometimento.
- **Dado** duplo clique no botão, **quando** dois pedidos idênticos saem, **então** o histórico ganha uma única linha.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-13 · Número de sequência e horário em cada lance

**Como** avaliador **quero** que cada lance aceito tenha número de sequência e horário do servidor **para** ter um histórico ordenado e auditável.

- **Prioridade:** Must
- **Regras:** `BR-BID-10`
- **Casos de uso:** UC12, UC18
- **Features:** F06, F10

**Critérios de aceite**

- **Dado** três lances aceitos no lote, **quando** o histórico é lido, **então** os lances têm `seq` 1, 2 e 3 sem lacunas e horários do servidor crescentes.
- **Dado** um lance recusado entre o 2º e o 3º, **quando** o histórico é lido, **então** a numeração continua 1, 2, 3, sem lacuna.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-14 · Posição no ranking de licitantes

**Como** licitante **quero** ver minha posição entre os licitantes do lote **para** saber o quão perto estou de liderar.

- **Prioridade:** Must
- **Regras:** `BR-BID-11`
- **Casos de uso:** UC13
- **Features:** F06, F07

**Critérios de aceite**

- **Dado** A com maior lance R$ 100,00, B com R$ 110,00, C com R$ 120,00, **quando** a sala é consultada por A, **então** a posição de A é 3º; a de C é 1º (líder).
- **Dado** o mesmo licitante com vários lances, **quando** o ranking é calculado, **então** conta somente o maior lance de cada licitante.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-15 · Prorrogação por lance dentro da janela

**Como** licitante **quero** que o lote seja prorrogado quando um lance entra nos últimos 2 minutos **para** ter chance de reagir a lances de última hora.

- **Prioridade:** Must
- **Regras:** `BR-TIME-01`
- **Casos de uso:** UC14
- **Features:** F06

**Critérios de aceite**

- **Dado** fim vigente às 12:00:00, **quando** um lance é aceito às 11:58:30 (restam 1:30), **então** o novo fim é 12:02:00 (fim atual + 2 min).
- **Dado** restam exatamente 2:00, **quando** um lance é aceito, **então** o fim também é prorrogado em 2 min (janela inclusiva).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-16 · Sem prorrogação fora da janela

**Como** licitante **quero** que lances antes da janela não mudem o fim **para** manter o horário previsto quando não há risco de última hora.

- **Prioridade:** Must
- **Regras:** `BR-TIME-01`
- **Casos de uso:** UC14
- **Features:** F06

**Critérios de aceite**

- **Dado** fim vigente às 12:00:00, **quando** um lance é aceito às 11:55:00 (restam 5:00), **então** o fim continua 12:00:00 e nenhum evento de prorrogação é emitido.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-17 · Limite total de 10 minutos de prorrogação

**Como** leiloeiro **quero** que as prorrogações somem no máximo 10 minutos por lote **para** evitar leilões que nunca terminam.

- **Prioridade:** Must
- **Regras:** `BR-TIME-02`
- **Casos de uso:** UC14
- **Features:** F06

**Critérios de aceite**

- **Dado** fim original 12:00 e lances aceitos nas janelas de 11:58:30, 12:00:30, 12:02:30, 12:04:30 e 12:06:30, **quando** cada lance é aceito, **então** os fins vigentes sucessivos são 12:02, 12:04, 12:06, 12:08 e 12:10 (5 prorrogações = 10 min).
- **Dado** o limite atingido e o fim vigente 12:10, **quando** um lance é aceito às 12:08:30, **então** o lance é aceito, mas o fim continua 12:10 (sem nova prorrogação).
- **Dado** o mesmo lote, **quando** um lance chega às 12:10:00, **então** `BID_LOT_ENDED`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-18 · Prorrogação registrada e avisada

**Como** licitante **quero** ver no histórico e na sala que o lote foi prorrogado **para** entender por que o cronômetro subiu.

- **Prioridade:** Must
- **Regras:** `BR-TIME-03`, `BR-AUD-07`
- **Casos de uso:** UC14
- **Features:** F06, F07, F10

**Critérios de aceite**

- **Dado** uma prorrogação de 2 min, **quando** o lance é aceito, **então** um evento EXTENSION (`endsAt`, `extendedMs`, `addedMs`) é registrado na cadeia de auditoria.
- **Dado** as salas abertas, **quando** o evento chega, **então** o cronômetro mostra o selo "+2 min" e um aviso temporário "Lote prorrogado" com o novo fim.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-BID-19 · Recusas claras na sala, com o valor mantido

**Como** licitante **quero** ver o motivo da recusa junto do campo e manter o valor digitado **para** corrigir o lance rapidamente.

- **Prioridade:** Must
- **Regras:** `BR-BID-06`, `BR-BID-07`
- **Casos de uso:** UC12
- **Features:** F06, F07

**Critérios de aceite**

- **Dado** um lance de R$ 105,00 recusado com mínimo R$ 110,00, **quando** a recusa chega, **então** a mensagem "pelo menos R$ 110,00" aparece junto do campo, o valor R$ 105,00 permanece e há atalho para o lance mínimo.
- **Dado** o idioma da interface alterado, **quando** a mesma recusa ocorre, **então** a mensagem aparece traduzida, vinda do código e dos dados do erro.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico RT — Tempo real (Real-time)

Domínio: **realtime** · Features: **F07**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-RT-01` | Sala do lote completa | Must | `BR-TIME-04`, `BR-BID-11` | UC11 | F07 | ✅ |
| `US-RT-02` | Tempo real por socket para usuários logados | Must | `BR-PERF-03` | UC21, UC13 | F07 | ✅ |
| `US-RT-03` | Consulta periódica para visitantes | Must | `BR-PERF-03`, `BR-PERF-01` | UC11, UC26 | F07 | ✅ |
| `US-RT-04` | Indicador de ganhando ou superado | Must | `BR-WALLET-03`, `BR-WALLET-04`, `BR-BID-11` | UC13 | F07 | ✅ |
| `US-RT-05` | Notificação de superação e atualização de saldo | Should | `BR-WALLET-04`, `BR-PERF-03` | UC13, UC05 | F02, F07 | ✅ |
| `US-RT-06` | Reconexão da sala | Must | `BR-PERF-03`, `BR-TIME-04` | UC21 | F07 | ✅ |
| `US-RT-07` | Eventos repetidos ou fora de ordem são ignorados | Should | `BR-PERF-03` | UC21 | F07 | ✅ |
| `US-RT-08` | Visitantes não atrasam os lances | Must | `BR-PERF-01`, `BR-PERF-05`, `BR-PERF-06` | UC26 | F07, F10 | ✅ |
| `US-RT-09` | Falha na leitura pública não derruba a operação | Must | `BR-PERF-02` | UC26 | F07 | ✅ |
| `US-RT-10` | Abertura, encerramento e cancelamento refletidos na sala | Must | `BR-LOT-05`, `BR-SETTLE-01` | UC10, UC15, UC21 | F07, F08 | ✅ |

### US-RT-01 · Sala do lote completa

**Como** visitante **quero** ver lance atual, mínimo aceito, incremento, nº de lances, cronômetro e histórico na sala do lote **para** acompanhar o leilão com todas as informações.

- **Prioridade:** Must
- **Regras:** `BR-TIME-04`, `BR-BID-11`
- **Casos de uso:** UC11
- **Features:** F07

**Critérios de aceite**

- **Dado** lote com lance atual R$ 130,00 e incremento R$ 10,00, **quando** a sala é aberta, **então** mostra lance atual R$ 130,00, mínimo R$ 140,00, incremento R$ 10,00 e o número de lances.
- **Dado** a sala, **quando** é exibida, **então** o cronômetro usa o relógio do servidor e há link para a auditoria do lote.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-02 · Tempo real por socket para usuários logados

**Como** licitante **quero** ver lances e eventos na sala sem recarregar a página **para** acompanhar o leilão ao vivo.

- **Prioridade:** Must
- **Regras:** `BR-PERF-03`
- **Casos de uso:** UC21, UC13
- **Features:** F07

**Critérios de aceite**

- **Dado** A e B logados na mesma sala, **quando** B dá um lance, **então** a sala de A mostra o novo lance atual em até 2 s, sem recarregar.
- **Dado** o handshake do socket, **quando** é feito sem `session` ou sem `ts_pass`, **então** a conexão é recusada.
- **Dado** a sala aberta, **quando** é exibida, **então** mostra o indicador "Conectado · tempo real".

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-03 · Consulta periódica para visitantes

**Como** visitante **quero** que a sala do lote se atualize sozinha mesmo sem login **para** acompanhar o leilão sem criar conta.

- **Prioridade:** Must
- **Regras:** `BR-PERF-03`, `BR-PERF-01`
- **Casos de uso:** UC11, UC26
- **Features:** F07

**Critérios de aceite**

- **Dado** um visitante na sala de um lote Ao vivo, **quando** passam 5 s (`VISITOR_POLL_MS`), **então** a sala consulta `GET /lots/:id` e mostra o lance atual atualizado.
- **Dado** a sala do visitante, **quando** é exibida, **então** um rótulo âmbar informa que a atualização é periódica e não em tempo real.
- **Dado** um visitante, **quando** tenta abrir o socket, **então** não usa socket (somente leitura por consulta).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-04 · Indicador de ganhando ou superado

**Como** licitante **quero** ver se estou ganhando ou superado e minha colocação **para** reagir rapidamente.

- **Prioridade:** Must
- **Regras:** `BR-WALLET-03`, `BR-WALLET-04`, `BR-BID-11`
- **Casos de uso:** UC13
- **Features:** F07

**Critérios de aceite**

- **Dado** A lidera o lote, **quando** a sala de A é exibida, **então** mostra a faixa verde "Você está ganhando · 1º lugar" e o valor comprometido.
- **Dado** B cobre A, **quando** o evento chega à sala de A, **então** a faixa vira âmbar "Você foi superado · 2º lugar" sem recarregar e o valor volta ao disponível.
- **Dado** A em dois lotes diferentes, **quando** A lidera nos dois, **então** os dois lances ficam comprometidos e o saldo disponível nunca é negativo.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-05 · Notificação de superação e atualização de saldo

**Como** licitante **quero** ser avisado quando sou superado e ver meu saldo atualizar sozinho **para** decidir o próximo lance com informações atuais.

- **Prioridade:** Should
- **Regras:** `BR-WALLET-04`, `BR-PERF-03`
- **Casos de uso:** UC13, UC05
- **Features:** F02, F07

**Critérios de aceite**

- **Dado** A superada por B, **quando** o evento `lot:outbid` chega, **então** um aviso (toast) informa o título do lote e o novo lance atual.
- **Dado** o evento `wallet:updated`, **quando** chega, **então** os cartões de total, comprometido e disponível da carteira e do cabeçalho se atualizam sem recarregar.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-06 · Reconexão da sala

**Como** licitante **quero** ver quando perdi a conexão e ter a sala ressincronizada ao voltar **para** não dar lances baseado em estado desatualizado.

- **Prioridade:** Must
- **Regras:** `BR-PERF-03`, `BR-TIME-04`
- **Casos de uso:** UC21
- **Features:** F07

**Critérios de aceite**

- **Dado** a conexão do socket cai, **quando** a sala está aberta, **então** aparece "Reconectando…", o campo e o botão de lance ficam desativados e o cronômetro segue o relógio do servidor.
- **Dado** a conexão volta, **quando** o cliente reenvia `lot:join`, **então** recebe o estado completo (`lot:snapshot`), a faixa some e o lance é reativado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-07 · Eventos repetidos ou fora de ordem são ignorados

**Como** licitante **quero** que a sala nunca regrida para um estado antigo **para** ver sempre o último lance correto.

- **Prioridade:** Should
- **Regras:** `BR-PERF-03`
- **Casos de uso:** UC21
- **Features:** F07

**Critérios de aceite**

- **Dado** o evento do lance `seq` 5 recebido depois do `seq` 6, **quando** o cliente o processa, **então** ele é ignorado e o lance atual continua o do `seq` 6.
- **Dado** a resposta do próprio `POST /bids`, **quando** chega, **então** é tratada como atualização e o evento repetido do mesmo `seq` é ignorado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-08 · Visitantes não atrasam os lances

**Como** avaliador **quero** garantir que a carga de visitantes não afete licitantes **para** manter o leilão justo e estável.

- **Prioridade:** Must
- **Regras:** `BR-PERF-01`, `BR-PERF-05`, `BR-PERF-06`
- **Casos de uso:** UC26
- **Features:** F07, F10

**Critérios de aceite**

- **Dado** 100 visitantes consultando a sala e a auditoria a cada 5 s, **quando** um licitante dá um lance, **então** o lance é aceito e propagado em até 2 s, como sem a carga.
- **Dado** a arquitetura, **quando** é inspecionada, **então** as leituras públicas não competem com a transação de lance pelo mesmo bloqueio de linha.
- **Dado** a página pública de auditoria e comprovante, **quando** recebem acessos concorrentes, **então** o tempo do lance de licitantes não se degrada.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-09 · Falha na leitura pública não derruba a operação

**Como** licitante **quero** que lances, saldo e encerramento continuem se a leitura pública estiver lenta ou fora **para** não perder um leilão por falha de visualização.

- **Prioridade:** Must
- **Regras:** `BR-PERF-02`
- **Casos de uso:** UC26
- **Features:** F07

**Critérios de aceite**

- **Dado** a leitura pública `GET /lots/:id` falhando, **quando** um licitante logado dá um lance pelo `POST /bids`, **então** o lance é aceito, o saldo é atualizado e o encerramento ocorre normalmente.
- **Dado** a falha de leitura, **quando** a sala de um visitante é exibida, **então** ela mostra um aviso e tenta de novo sem quebrar a página.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-RT-10 · Abertura, encerramento e cancelamento refletidos na sala

**Como** visitante **quero** ver a sala mudar de estado sem recarregar **para** saber na hora que o lote abriu, fechou ou foi cancelado.

- **Prioridade:** Must
- **Regras:** `BR-LOT-05`, `BR-SETTLE-01`
- **Casos de uso:** UC10, UC15, UC21
- **Features:** F07, F08

**Critérios de aceite**

- **Dado** um lote Agendado cuja hora chega, **quando** o evento `lot:opened` chega (ou a consulta periódica), **então** o formulário de lance é habilitado sem recarregar.
- **Dado** o lote encerra, **quando** `lot:closed` chega, **então** a sala mostra o resultado (arrematado por pseudônimo e valor, ou sem lances) e remove o formulário.
- **Dado** o lote cancelado, **quando** `lot:cancelled` chega, **então** a sala mostra "lote cancelado".

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico SET — Liquidação e comprovantes (Settlement & Receipts)

Domínio: **auctions, payments** · Features: **F08, F09**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-SET-01` | Encerramento automático no fim vigente | Must | `BR-TIME-05`, `BR-SETTLE-03` | UC15 | F08 | ✅ |
| `US-SET-02` | Liquidação do arremate | Must | `BR-SETTLE-01`, `BR-SETTLE-04`, `BR-SETTLE-05` | UC15 | F08 | ✅ |
| `US-SET-03` | Lote sem lances fecha sem vencedor | Must | `BR-SETTLE-02` | UC15 | F08 | ✅ |
| `US-SET-04` | Liquidação única e completa | Must | `BR-SETTLE-03` | UC15 | F08 | ✅ |
| `US-SET-05` | Lote prorrogado encerra no fim vigente | Must | `BR-TIME-01`, `BR-SETTLE-01` | UC15, UC14 | F08 | ✅ |
| `US-SET-06` | Comprovante do arremate | Must | `BR-SETTLE-06` | UC17, UC15 | F08, F09 | ✅ |
| `US-SET-07` | Comprovante público e compartilhável | Must | `BR-SETTLE-06`, `BR-PRIV-01`, `BR-AUD-01` | UC17 | F09 | ✅ |
| `US-SET-08` | Comprovante inexistente | Must | `BR-SETTLE-06` | UC17 | F09 | ✅ |
| `US-SET-09` | Comprovante com a API externa fora | Must | `BR-EXT-02`, `BR-AUD-08` | UC17, UC20 | F09 | ✅ |
| `US-SET-10` | Meus arremates: participando e histórico | Must | `BR-BID-11`, `BR-SETTLE-06` | UC16 | F09 | ✅ |
| `US-SET-11` | Resultado do lote encerrado na sala | Should | `BR-SETTLE-01`, `BR-SETTLE-02`, `BR-SETTLE-06` | UC15, UC16 | F08, F09 | ✅ |
| `US-SET-12` | Resultado por lote e total recebido pelo leiloeiro | Must | `BR-SETTLE-07`, `BR-WALLET-08`, `BR-SETTLE-05` | UC09 | F04, F08 | ✅ |

### US-SET-01 · Encerramento automático no fim vigente

**Como** leiloeiro **quero** que o lote feche sozinho exatamente no fim vigente **para** não depender de ninguém conectado.

- **Prioridade:** Must
- **Regras:** `BR-TIME-05`, `BR-SETTLE-03`
- **Casos de uso:** UC15
- **Features:** F08

**Critérios de aceite**

- **Dado** lote com fim vigente às 15:00 e nenhum usuário conectado, **quando** o relógio do servidor chega às 15:00, **então** o job (a cada 1 s) fecha o lote e o resultado fica gravado.
- **Dado** o servidor reiniciado após o horário de fim, **quando** ele sobe, **então** os lotes vencidos são fechados no boot.
- **Dado** a execução do job (`closeDueLots`) várias vezes, **quando** o mesmo lote vencido é avaliado, **então** ele é liquidado uma única vez.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-02 · Liquidação do arremate

**Como** licitante **quero** que, ao vencer, o valor seja debitado de mim e creditado ao leiloeiro **para** concluir a compra.

- **Prioridade:** Must
- **Regras:** `BR-SETTLE-01`, `BR-SETTLE-04`, `BR-SETTLE-05`
- **Casos de uso:** UC15
- **Features:** F08

**Critérios de aceite**

- **Dado** A vence com R$ 200,00 e carteira 500/200/300, **quando** o lote encerra, **então** a carteira de A fica total R$ 300,00 e comprometido R$ 0,00, com débito de arremate no extrato.
- **Dado** o leiloeiro com total R$ 0,00, **quando** o lote encerra, **então** o total dele sobe R$ 200,00 (100%, sem comissão) com crédito de arremate no extrato.
- **Dado** o valor já estava comprometido, **quando** a liquidação ocorre, **então** não falha por saldo insuficiente.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-03 · Lote sem lances fecha sem vencedor

**Como** leiloeiro **quero** que um lote sem lances encerre sem vencedor **para** ver o resultado correto.

- **Prioridade:** Must
- **Regras:** `BR-SETTLE-02`
- **Casos de uso:** UC15
- **Features:** F08

**Critérios de aceite**

- **Dado** lote Ao vivo sem lances, **quando** o fim chega, **então** o lote vira Encerrado com resultado `UNSOLD`, sem comprovante e sem movimentação de saldo.
- **Dado** a vitrine, **quando** mostra o lote encerrado, **então** exibe "Sem lances".

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-04 · Liquidação única e completa

**Como** avaliador **quero** que débito, crédito, resultado e comprovante aconteçam juntos ou nenhum, e nunca duas vezes **para** evitar dinheiro criado ou perdido.

- **Prioridade:** Must
- **Regras:** `BR-SETTLE-03`
- **Casos de uso:** UC15
- **Features:** F08

**Critérios de aceite**

- **Dado** duas execuções simultâneas do fechamento do mesmo lote, **quando** ambas rodam, **então** exatamente uma liquida e a soma dos saldos do sistema permanece constante.
- **Dado** uma falha no meio da liquidação, **quando** a transação é abortada, **então** nenhum débito, crédito, resultado ou comprovante é gravado e o lote pode ser fechado de novo.
- **Dado** o lote já liquidado, **quando** o fechamento é chamado de novo, **então** nada muda.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-05 · Lote prorrogado encerra no fim vigente

**Como** licitante **quero** que o fechamento respeite o fim prorrogado **para** não perder a chance dos últimos lances.

- **Prioridade:** Must
- **Regras:** `BR-TIME-01`, `BR-SETTLE-01`
- **Casos de uso:** UC15, UC14
- **Features:** F08

**Critérios de aceite**

- **Dado** fim original 12:00 prorrogado para 12:02 e depois 12:04, **quando** o relógio chega a 12:02, **então** o lote ainda está Ao vivo.
- **Dado** o relógio chega a 12:04:00, **quando** o job roda, **então** o lote é fechado e liquidado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-06 · Comprovante do arremate

**Como** licitante **quero** receber um comprovante com código único e imprevisível **para** ter prova do arremate e poder compartilhá-la.

- **Prioridade:** Must
- **Regras:** `BR-SETTLE-06`
- **Casos de uso:** UC17, UC15
- **Features:** F08, F09

**Critérios de aceite**

- **Dado** A vence o lote, **quando** a liquidação termina, **então** existe um comprovante com código único e imprevisível, item (título/imagem), valor final, data e hora, leiloeiro (nome de exibição), arrematante (pseudônimo), nº de lances, link para a auditoria e impressão digital do histórico.
- **Dado** dois comprovantes, **quando** seus códigos são comparados, **então** são diferentes e não sequenciais.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-07 · Comprovante público e compartilhável

**Como** visitante **quero** abrir um comprovante pelo link sem login **para** conferir um arremate compartilhado por outra pessoa.

- **Prioridade:** Must
- **Regras:** `BR-SETTLE-06`, `BR-PRIV-01`, `BR-AUD-01`
- **Casos de uso:** UC17
- **Features:** F09

**Critérios de aceite**

- **Dado** o link do comprovante copiado pelo vencedor, **quando** ele é aberto em janela anônima, **então** a página abre sem pedir login.
- **Dado** o comprovante, **quando** é exibido, **então** não mostra nome, e-mail nem id interno do arrematante.
- **Dado** o botão "Copiar link", **quando** é acionado, **então** o link do comprovante vai para a área de transferência.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-08 · Comprovante inexistente

**Como** visitante **quero** ser avisado quando o código do comprovante não existe **para** saber que o link está errado.

- **Prioridade:** Must
- **Regras:** `BR-SETTLE-06`
- **Casos de uso:** UC17
- **Features:** F09

**Critérios de aceite**

- **Dado** o código `XXXX-0000` que não existe, **quando** `/comprovantes/XXXX-0000` é aberto, **então** aparece "Comprovante não encontrado" (`RECEIPT_NOT_FOUND`, 404).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-09 · Comprovante com a API externa fora

**Como** visitante **quero** abrir o comprovante mesmo com a API de itens fora do ar **para** ter acesso ao comprovante em qualquer circunstância.

- **Prioridade:** Must
- **Regras:** `BR-EXT-02`, `BR-AUD-08`
- **Casos de uso:** UC17, UC20
- **Features:** F09

**Critérios de aceite**

- **Dado** a API externa em modo `down`, **quando** o comprovante é aberto, **então** título, imagem (ou imagem padrão) e atributos vêm da cópia guardada no lote.
- **Dado** o mesmo cenário, **quando** o link da auditoria do comprovante é aberto, **então** a auditoria também carrega.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-10 · Meus arremates: participando e histórico

**Como** licitante **quero** ver os lotes em que participo e o histórico de resultados **para** acompanhar o que ganhei e perdi.

- **Prioridade:** Must
- **Regras:** `BR-BID-11`, `BR-SETTLE-06`
- **Casos de uso:** UC16
- **Features:** F09

**Critérios de aceite**

- **Dado** A lidera o lote L1 e foi superada no L2, **quando** a aba Participando é aberta, **então** L1 aparece "Ganhando" e L2 "Superado", ambos com a posição e o lance atual.
- **Dado** A venceu o lote L3 e perdeu o L4, **quando** a aba Histórico é aberta, **então** L3 aparece "Vencido" com acesso ao comprovante e a copiar o link; L4 aparece "Perdido" com valor final e acesso à auditoria.
- **Dado** uma aba sem itens, **quando** ela é exibida, **então** aparece o estado vazio.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-11 · Resultado do lote encerrado na sala

**Como** licitante **quero** ver o resultado do lote na própria sala **para** saber se venci e agir sobre o comprovante.

- **Prioridade:** Should
- **Regras:** `BR-SETTLE-01`, `BR-SETTLE-02`, `BR-SETTLE-06`
- **Casos de uso:** UC15, UC16
- **Features:** F08, F09

**Critérios de aceite**

- **Dado** o vencedor A abre a sala encerrada, **quando** a sala é exibida, **então** mostra "Você venceu este lote!" com o valor debitado e as ações de ver comprovante e compartilhar o link.
- **Dado** outro usuário abre a mesma sala, **quando** ela é exibida, **então** mostra "Arrematado por Licitante 7F3A" sem ações.
- **Dado** lote sem lances, **quando** a sala é aberta, **então** mostra "Encerrado sem vencedor".

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SET-12 · Resultado por lote e total recebido pelo leiloeiro

**Como** leiloeiro **quero** ver, por lote encerrado, se foi arrematado e por quanto, e o total recebido **para** acompanhar meu resultado financeiro.

- **Prioridade:** Must
- **Regras:** `BR-SETTLE-07`, `BR-WALLET-08`, `BR-SETTLE-05`
- **Casos de uso:** UC09
- **Features:** F04, F08

**Critérios de aceite**

- **Dado** dois lotes arrematados por R$ 200,00 e R$ 350,00 e um sem lances, **quando** o leiloeiro abre o painel, **então** vê "Arrematado por R$ 200,00", "Arrematado por R$ 350,00", "Sem lances" e total recebido R$ 550,00.
- **Dado** o leiloeiro, **quando** vê o extrato, **então** há um crédito de arremate para cada lote vendido.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico AUD — Auditoria e privacidade (Audit & Privacy)

Domínio: **audit** · Features: **F10**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-AUD-01` | Auditoria pública sem login | Must | `BR-AUD-01` | UC18 | F10 | ✅ |
| `US-AUD-02` | Selo recalculado a cada acesso | Must | `BR-AUD-02` | UC18 | F10 | ✅ |
| `US-AUD-03` | Cadeia de hashes com HMAC | Must | `BR-AUD-06`, `BR-AUD-03` | UC18 | F10 | ✅ |
| `US-AUD-04` | Detectar alteração de valor, autor ou horário | Must | `BR-AUD-03` | UC18 | F10 | ✅ |
| `US-AUD-05` | Detectar remoção do meio, inserção e reordenação | Must | `BR-AUD-03` | UC18 | F10 | ✅ |
| `US-AUD-06` | Detectar remoção dos últimos lances | Must | `BR-AUD-04` | UC18 | F10 | ✅ |
| `US-AUD-07` | Indicar o ponto da quebra | Must | `BR-AUD-05` | UC18 | F10 | ✅ |
| `US-AUD-08` | Prorrogações, cancelamento e fechamento no histórico auditado | Must | `BR-AUD-07`, `BR-TIME-03` | UC18, UC14 | F10 | ✅ |
| `US-AUD-09` | Auditoria independente da API externa | Must | `BR-AUD-08`, `BR-EXT-02` | UC18, UC20 | F10 | ✅ |
| `US-AUD-10` | Passo a passo para adulterar no README | Must | `BR-AUD-06` | UC18, UC22 | F10, F11 | ✅ |
| `US-AUD-11` | Auditoria de lote ao vivo | Should | `BR-AUD-01`, `BR-AUD-02` | UC18 | F10 | ✅ |
| `US-AUD-12` | Impressão digital do histórico no comprovante | Must | `BR-AUD-04`, `BR-SETTLE-06` | UC17, UC18 | F09, F10 | ✅ |
| `US-AUD-13` | Privacidade: nenhum dado pessoal em auditoria e comprovante | Must | `BR-PRIV-01` | UC19, UC17, UC18 | F09, F10 | ✅ |
| `US-AUD-14` | Pseudônimo estável no lote e diferente entre lotes | Must | `BR-PRIV-02` | UC19 | F10, F07 | ✅ |
| `US-AUD-15` | "Você" nos meus lances na sala | Must | `BR-PRIV-03` | UC19, UC13 | F07 | ✅ |
| `US-AUD-16` | Leiloeiro identificado pelo nome de exibição | Should | `BR-PRIV-04` | UC19, UC17 | F09, F07 | ✅ |

### US-AUD-01 · Auditoria pública sem login

**Como** visitante **quero** abrir o histórico de lances de qualquer lote sem login **para** conferir a transparência do leilão.

- **Prioridade:** Must
- **Regras:** `BR-AUD-01`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** um lote Ao vivo ou Encerrado, **quando** `/lotes/:id/auditoria` é aberto por um visitante, **então** a página mostra os lances em ordem com a verificação de cada um, sem pedir login.
- **Dado** um id inexistente, **quando** a auditoria é aberta, **então** `LOT_NOT_FOUND`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-02 · Selo recalculado a cada acesso

**Como** visitante **quero** ver o selo Íntegro ou Adulterado sempre recalculado **para** não depender de um selo guardado que pode ser falsificado.

- **Prioridade:** Must
- **Regras:** `BR-AUD-02`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** um histórico íntegro, **quando** a auditoria é aberta, **então** o selo é verde "Histórico íntegro" com o horário da verificação.
- **Dado** alteração direta no banco entre dois acessos, **quando** a auditoria é aberta de novo, **então** o selo muda para "Adulterado" sem nenhum cache.
- **Dado** o banco, **quando** é inspecionado, **então** não existe coluna ou valor de selo armazenado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-03 · Cadeia de hashes com HMAC

**Como** avaliador **quero** que o histórico use uma cadeia de hashes encadeados com chave secreta **para** ter uma técnica de integridade clara e explicada.

- **Prioridade:** Must
- **Regras:** `BR-AUD-06`, `BR-AUD-03`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** cada evento (lance, prorrogação, cancelamento, fechamento), **quando** é registrado, **então** recebe `seq`, `prevHash` e `hash` (HMAC-SHA256 sobre JSON canônico com segredo do servidor) e o `chainHead` do lote é atualizado na mesma transação.
- **Dado** a cadeia de um lote, **quando** é verificada, **então** o hash recalculado de cada elo confere com o gravado e com o `prevHash` do elo seguinte.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-04 · Detectar alteração de valor, autor ou horário

**Como** visitante **quero** ver o selo Adulterado se um lance foi modificado **para** ter certeza de que valores e autores não foram trocados.

- **Prioridade:** Must
- **Regras:** `BR-AUD-03`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** o valor do lance `seq` 2 alterado direto no banco, **quando** a auditoria é aberta, **então** o selo é Adulterado.
- **Dado** o autor do lance alterado direto no banco, **quando** a auditoria é aberta, **então** o selo é Adulterado.
- **Dado** o horário do lance alterado direto no banco, **quando** a auditoria é aberta, **então** o selo é Adulterado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-05 · Detectar remoção do meio, inserção e reordenação

**Como** visitante **quero** ver o selo Adulterado se um lance do meio foi removido, inserido depois ou a ordem foi trocada **para** ter certeza de que a sequência está completa e na ordem.

- **Prioridade:** Must
- **Regras:** `BR-AUD-03`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** o lance `seq` 2 de 4 removido direto no banco, **quando** a auditoria é aberta, **então** o selo é Adulterado.
- **Dado** um lance extra inserido direto no banco, **quando** a auditoria é aberta, **então** o selo é Adulterado.
- **Dado** dois lances com `seq` trocados, **quando** a auditoria é aberta, **então** o selo é Adulterado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-06 · Detectar remoção dos últimos lances

**Como** visitante **quero** ver o selo Adulterado se os últimos lances foram apagados **para** não ser enganado por um histórico que "termina mais cedo".

- **Prioridade:** Must
- **Regras:** `BR-AUD-04`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** o último lance (`seq` 4 de 4) removido direto no banco, **quando** a auditoria é aberta, **então** o selo é Adulterado pois o `chainHead` do lote não confere com o último elo.
- **Dado** o `chainHead` apagado ou alterado, **quando** a auditoria é aberta, **então** o selo é Adulterado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-07 · Indicar o ponto da quebra

**Como** visitante **quero** saber a partir de qual lance a sequência deixa de ser confiável **para** entender o alcance da adulteração.

- **Prioridade:** Must
- **Regras:** `BR-AUD-05`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** o lance `seq` 3 alterado em um histórico de 5 lances, **quando** a auditoria é aberta, **então** o selo informa que a sequência deixa de ser confiável a partir de `seq` 3.
- **Dado** a tabela de lances, **quando** é exibida, **então** os lances `seq` 3, 4 e 5 aparecem como "Não confiável" e `seq` 1 e 2 como verificados.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-08 · Prorrogações, cancelamento e fechamento no histórico auditado

**Como** visitante **quero** ver prorrogações, cancelamento e fechamento como parte do histórico **para** auditar também as mudanças de prazo e de estado.

- **Prioridade:** Must
- **Regras:** `BR-AUD-07`, `BR-TIME-03`
- **Casos de uso:** UC18, UC14
- **Features:** F10

**Critérios de aceite**

- **Dado** um lote prorrogado e encerrado, **quando** a auditoria é aberta, **então** a cadeia contém os eventos BID, EXTENSION e CLOSED em ordem.
- **Dado** um lote cancelado, **quando** a auditoria é aberta, **então** a cadeia contém o evento CANCELLED.
- **Dado** um evento EXTENSION alterado no banco, **quando** a auditoria é aberta, **então** o selo é Adulterado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-09 · Auditoria independente da API externa

**Como** visitante **quero** abrir a auditoria mesmo com a API de itens fora do ar **para** ter a auditoria sempre disponível.

- **Prioridade:** Must
- **Regras:** `BR-AUD-08`, `BR-EXT-02`
- **Casos de uso:** UC18, UC20
- **Features:** F10

**Critérios de aceite**

- **Dado** a API externa em modo `down`, **quando** a auditoria é aberta, **então** a página carrega normalmente com todos os dados guardados.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-10 · Passo a passo para adulterar no README

**Como** avaliador **quero** seguir um passo a passo para adulterar o histórico e ver a detecção **para** validar a técnica de integridade.

- **Prioridade:** Must
- **Regras:** `BR-AUD-06`
- **Casos de uso:** UC18, UC22
- **Features:** F10, F11

**Critérios de aceite**

- **Dado** o README, **quando** é lido, **então** descreve a técnica (cadeia de hashes com HMAC e `chainHead`) e o passo a passo SQL para alterar um lance.
- **Dado** o passo a passo executado em um lote do seed, **quando** a auditoria é reaberta, **então** o selo muda para Adulterado e mostra o ponto da quebra.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-11 · Auditoria de lote ao vivo

**Como** visitante **quero** auditar um lote enquanto ele ainda está ao vivo **para** acompanhar a integridade durante o leilão.

- **Prioridade:** Should
- **Regras:** `BR-AUD-01`, `BR-AUD-02`
- **Casos de uso:** UC18
- **Features:** F10

**Critérios de aceite**

- **Dado** um lote Ao vivo íntegro, **quando** a auditoria é aberta, **então** o selo diz "íntegro até agora".
- **Dado** um novo lance aceito, **quando** a página está aberta, **então** o lance entra na lista sozinho e a verificação é refeita.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-12 · Impressão digital do histórico no comprovante

**Como** licitante **quero** que o comprovante carregue a impressão digital do histórico **para** ligar o comprovante à auditoria do lote.

- **Prioridade:** Must
- **Regras:** `BR-AUD-04`, `BR-SETTLE-06`
- **Casos de uso:** UC17, UC18
- **Features:** F09, F10

**Critérios de aceite**

- **Dado** o comprovante de um lote encerrado, **quando** é exibido, **então** mostra o `chainHead` como impressão digital e o link para a auditoria.
- **Dado** os últimos lances removidos do banco depois do arremate, **quando** a auditoria é aberta, **então** o `chainHead` do comprovante não confere e o selo é Adulterado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-13 · Privacidade: nenhum dado pessoal em auditoria e comprovante

**Como** licitante **quero** que meu nome, e-mail e id interno nunca apareçam em páginas públicas **para** ter minha identidade protegida.

- **Prioridade:** Must
- **Regras:** `BR-PRIV-01`
- **Casos de uso:** UC19, UC17, UC18
- **Features:** F09, F10

**Critérios de aceite**

- **Dado** as respostas `GET /lots/:id/audit` e `GET /receipts/:code`, **quando** são inspecionadas, **então** não contêm nome, e-mail nem id interno de nenhum usuário.
- **Dado** a página de auditoria e o comprovante, **quando** são lidos por um visitante, **então** mostram apenas pseudônimos e o nome de exibição do leiloeiro.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-14 · Pseudônimo estável no lote e diferente entre lotes

**Como** licitante **quero** ser identificado por um pseudônimo estável dentro do lote **para** ser reconhecível pelos lances sem me expor.

- **Prioridade:** Must
- **Regras:** `BR-PRIV-02`
- **Casos de uso:** UC19
- **Features:** F10, F07

**Critérios de aceite**

- **Dado** A com pseudônimo "Licitante 7F3A" no lote L1, **quando** A dá novos lances em L1, **então** o pseudônimo continua "Licitante 7F3A" em todos.
- **Dado** A participando de L2, **quando** o pseudônimo de A em L2 é consultado, **então** é diferente do de L1 (código de 4 caracteres distinto).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-15 · "Você" nos meus lances na sala

**Como** licitante **quero** ver meus lances destacados como "Você" na sala **para** reconhecer rapidamente meu histórico.

- **Prioridade:** Must
- **Regras:** `BR-PRIV-03`
- **Casos de uso:** UC19, UC13
- **Features:** F07

**Critérios de aceite**

- **Dado** A logada na sala do lote L1, **quando** o histórico é exibido, **então** os lances de A aparecem como "Você" e os de outros com seus pseudônimos.
- **Dado** a auditoria pública do mesmo lote, **quando** é aberta, **então** o pseudônimo de A aparece, nunca "Você".

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-AUD-16 · Leiloeiro identificado pelo nome de exibição

**Como** visitante **quero** ver quem é o leiloeiro do lote pelo nome de exibição **para** saber quem está vendendo.

- **Prioridade:** Should
- **Regras:** `BR-PRIV-04`
- **Casos de uso:** UC19, UC17
- **Features:** F09, F07

**Critérios de aceite**

- **Dado** um lote do leiloeiro "Casa Alfa", **quando** a sala e o comprovante são abertos, **então** aparece "Casa Alfa" como leiloeiro, sem e-mail nem id interno.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico SEC — Segurança anti-bot (Security / Turnstile)

Domínio: **security** · Features: **F13**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-SEC-01` | Verificação invisível em todas as rotas | Must | `BR-SEC-01`, `BR-SEC-02` | UC27 | F13 | ✅ |
| `US-SEC-02` | Validação sempre no servidor | Must | `BR-SEC-03` | UC27 | F13 | ✅ |
| `US-SEC-03` | Token novo e de uso único em toda escrita | Must | `BR-SEC-04` | UC27 | F13 | ✅ |
| `US-SEC-04` | Passe de leitura para GET e socket | Must | `BR-SEC-05` | UC27 | F13 | ✅ |
| `US-SEC-05` | Falha da verificação com mensagem simples | Must | `BR-SEC-06`, `BR-SEC-09` | UC27 | F13 | ✅ |
| `US-SEC-06` | Renovação automática, inclusive com a sala aberta | Must | `BR-SEC-04`, `BR-SEC-05` | UC27 | F13, F07 | ✅ |
| `US-SEC-07` | Falha fechada se o Cloudflare estiver indisponível | Must | `BR-SEC-07` | UC27 | F13 | 🟡 |
| `US-SEC-08` | Chaves por ambiente e chaves de teste | Must | `BR-SEC-08` | UC27 | F13, F12 | ✅ |
| `US-SEC-09` | Mensagens de erro genéricas | Should | `BR-SEC-09` | UC27, UC02 | F13, F01 | ✅ |

### US-SEC-01 · Verificação invisível em todas as rotas

**Como** visitante **quero** ser verificado em segundo plano em qualquer página ou operação **para** ter o produto protegido de bots sem desafios na minha tela.

- **Prioridade:** Must
- **Regras:** `BR-SEC-01`, `BR-SEC-02`
- **Casos de uso:** UC27
- **Features:** F13

**Critérios de aceite**

- **Dado** qualquer rota (vitrine, auditoria, comprovante, carteira, lance), **quando** a página é aberta, **então** o widget invisível gera o token e nenhuma caixa ou desafio aparece.
- **Dado** as rotas isentas `GET /api/health`, `POST /api/turnstile/verify` e `/api/test/*` (somente com TEST_MODE=1), **quando** são chamadas sem token, **então** são atendidas; todas as demais exigem verificação.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SEC-02 · Validação sempre no servidor

**Como** avaliador **quero** que o token seja validado pelo Cloudflare no servidor antes de atender a rota **para** que o bot não consiga burlar a checagem.

- **Prioridade:** Must
- **Regras:** `BR-SEC-03`
- **Casos de uso:** UC27
- **Features:** F13

**Critérios de aceite**

- **Dado** uma escrita com o cabeçalho `cf-turnstile-response` inventado, **quando** ela chega ao servidor, **então** o `siteverify` reprova e a resposta é 403 `TURNSTILE_FAILED`.
- **Dado** a validação, **quando** é inspecionada, **então** ocorre antes de qualquer lógica de negócio da rota.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SEC-03 · Token novo e de uso único em toda escrita

**Como** visitante **quero** que cada ação de escrita use um token novo **para** impedir reutilização de tokens.

- **Prioridade:** Must
- **Regras:** `BR-SEC-04`
- **Casos de uso:** UC27
- **Features:** F13

**Critérios de aceite**

- **Dado** uma escrita (lance, depósito, criar ou cancelar lote, login), **quando** ela é enviada, **então** leva o cabeçalho `cf-turnstile-response` com um token novo e o front renova o token depois.
- **Dado** o mesmo token enviado duas vezes (chave de teste "duplicado"), **quando** a segunda escrita chega, **então** 403 `TURNSTILE_FAILED`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SEC-04 · Passe de leitura para GET e socket

**Como** visitante **quero** que leituras e o socket usem um passe de leitura em vez de um token por requisição **para** navegar sem custo de verificação a cada GET.

- **Prioridade:** Must
- **Regras:** `BR-SEC-05`
- **Casos de uso:** UC27
- **Features:** F13

**Critérios de aceite**

- **Dado** `POST /api/turnstile/verify` com token válido, **quando** ele é chamado, **então** responde 204 e define o cookie `ts_pass` assinado com validade de 4 minutos.
- **Dado** um GET sem `ts_pass` válido, **quando** ele chega, **então** 403 `TURNSTILE_FAILED`.
- **Dado** o handshake do socket sem `ts_pass`, **quando** ele chega, **então** a conexão é recusada.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SEC-05 · Falha da verificação com mensagem simples

**Como** visitante **quero** ver uma mensagem simples e poder tentar de novo quando a verificação falha **para** não ficar preso sem saber o que fazer.

- **Prioridade:** Must
- **Regras:** `BR-SEC-06`, `BR-SEC-09`
- **Casos de uso:** UC27
- **Features:** F13

**Critérios de aceite**

- **Dado** a chave de site de teste que falha (`2x00000000000000000000BB`), **quando** qualquer rota é aberta, **então** aparece a tela de falha com texto simples, o botão "Tentar de novo" e o código `TURNSTILE_FAILED`, sem detalhes técnicos.
- **Dado** token ausente, vencido, reutilizado ou reprovado, **quando** a rota é chamada, **então** todos resultam em `TURNSTILE_FAILED`.
- **Dado** "Tentar de novo", **quando** é acionado, **então** um novo token é obtido e a operação pode ser refeita.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SEC-06 · Renovação automática, inclusive com a sala aberta

**Como** licitante **quero** que a verificação se renove antes de vencer **para** continuar dando lances numa sala aberta por muito tempo.

- **Prioridade:** Must
- **Regras:** `BR-SEC-04`, `BR-SEC-05`
- **Casos de uso:** UC27
- **Features:** F13, F07

**Critérios de aceite**

- **Dado** uma sala aberta por mais de 5 minutos, **quando** o licitante dá um lance, **então** o lance é aceito, pois o token e o passe foram renovados antes de vencer.
- **Dado** o passe com 4 minutos de validade, **quando** o tempo se aproxima do fim, **então** o front chama `POST /api/turnstile/verify` e atualiza o `ts_pass` sem ação do usuário.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SEC-07 · Falha fechada se o Cloudflare estiver indisponível

**Como** avaliador **quero** que todas as rotas sejam recusadas se o Cloudflare estiver fora **para** não deixar o sistema aberto a bots por uma falha externa.

- **Prioridade:** Must
- **Regras:** `BR-SEC-07`
- **Casos de uso:** UC27
- **Features:** F13

**Critérios de aceite**

- **Dado** o `siteverify` do Cloudflare indisponível, **quando** qualquer rota protegida é chamada, **então** é recusada (403 `TURNSTILE_FAILED`) com aviso ao usuário.
- **Dado** o Cloudflare volta, **quando** a rota é chamada de novo, **então** o acesso é restabelecido.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [ ] Validado

### US-SEC-08 · Chaves por ambiente e chaves de teste

**Como** avaliador **quero** que as chaves fiquem em variáveis de ambiente e as de teste sejam usadas em dev e E2E **para** nunca expor a chave secreta e poder testar todos os cenários.

- **Prioridade:** Must
- **Regras:** `BR-SEC-08`
- **Casos de uso:** UC27
- **Features:** F13, F12

**Critérios de aceite**

- **Dado** o código do front e o bundle, **quando** são inspecionados, **então** não contêm a chave secreta, apenas a de site.
- **Dado** dev e E2E, **quando** executam, **então** usam as chaves de teste do Cloudflare (passa `1x00000000000000000000BB`, falha `2x00000000000000000000BB`; secret validando `1x0000000000000000000000000000000AA`, reprovando `2x0000000000000000000000000000000AA`, duplicado `3x0000000000000000000000000000000AA`).

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-SEC-09 · Mensagens de erro genéricas

**Como** avaliador **quero** que as mensagens de segurança não revelem detalhes internos **para** não ajudar um atacante.

- **Prioridade:** Should
- **Regras:** `BR-SEC-09`
- **Casos de uso:** UC27, UC02
- **Features:** F13, F01

**Critérios de aceite**

- **Dado** qualquer falha de Turnstile ou de login, **quando** a resposta é lida, **então** a mensagem é genérica e não expõe motivo interno, e-mail existente nem stack.
- **Dado** um erro inesperado no servidor, **quando** a resposta é enviada, **então** o código é `INTERNAL_ERROR` (500) com mensagem genérica, sem stack nem detalhes internos.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico I18N — Internacionalização (i18n)

Domínio: **web (shared)** · Features: **F00**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-I18N-01` | Alternar idioma entre en e pt-BR | Must | — | — | F00 | ✅ |
| `US-I18N-02` | Paridade de chaves entre idiomas | Must | `BR-QA-02` | — | F12 | ✅ |
| `US-I18N-03` | Erros traduzidos pelo código | Must | `BR-BID-06`, `BR-SEC-06` | UC12 | F06, F00 | ✅ |
| `US-I18N-04` | Formatação de moeda e data por idioma | Must | — | UC07 | F00 | ✅ |
| `US-I18N-05` | Estados, atributos do item e pseudônimo traduzidos | Should | `BR-PRIV-02` | UC19 | F00 | ✅ |
| `US-I18N-06` | API e código sempre em inglês | Should | — | — | F00 | ✅ |

### US-I18N-01 · Alternar idioma entre en e pt-BR

**Como** usuário **quero** alternar o idioma da interface entre English e Português **para** usar o produto no idioma que prefiro.

- **Prioridade:** Must
- **Regras:** —
- **Casos de uso:** —
- **Features:** F00

**Critérios de aceite**

- **Dado** o primeiro acesso de um navegador em pt-BR, **quando** o site abre, **então** a interface aparece em pt-BR; em outro idioma, aparece em `en` (fallback).
- **Dado** o seletor de idioma, **quando** o usuário escolhe English, **então** todos os textos mudam sem recarregar e a escolha fica salva em `localStorage('locale')`.
- **Dado** o usuário volta ao site, **quando** ele reabre, **então** o idioma salvo é aplicado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-I18N-02 · Paridade de chaves entre idiomas

**Como** avaliador **quero** que toda chave de tradução exista em en e pt-BR **para** nunca exibir uma chave crua ao usuário.

- **Prioridade:** Must
- **Regras:** `BR-QA-02`
- **Casos de uso:** —
- **Features:** F12

**Critérios de aceite**

- **Dado** os arquivos de locale, **quando** o teste de paridade roda, **então** falha se qualquer chave existir em um idioma e não no outro.
- **Dado** os componentes, **quando** são inspecionados, **então** nenhum texto visível ao usuário está fixo no componente.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-I18N-03 · Erros traduzidos pelo código

**Como** usuário **quero** ver as mensagens de recusa no meu idioma **para** entender o que aconteceu.

- **Prioridade:** Must
- **Regras:** `BR-BID-06`, `BR-SEC-06`
- **Casos de uso:** UC12
- **Features:** F06, F00

**Critérios de aceite**

- **Dado** a API respondendo em inglês com `code` e `data`, **quando** o front exibe o erro, **então** a mensagem é a tradução de `errors.<CODE>` interpolada com `data` (ex.: mínimo R$ 110,00 / R$ 110.00).
- **Dado** o idioma muda com um erro na tela, **quando** o seletor é acionado, **então** a mensagem aparece traduzida.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-I18N-04 · Formatação de moeda e data por idioma

**Como** usuário **quero** ver valores e horários formatados conforme o idioma **para** ler preços e prazos sem ambiguidade.

- **Prioridade:** Must
- **Regras:** —
- **Casos de uso:** UC07
- **Features:** F00

**Critérios de aceite**

- **Dado** o valor 12345 centavos, **quando** é exibido em pt-BR, **então** aparece "R$ 123,45"; em `en`, aparece com a moeda BRL no formato inglês.
- **Dado** horários de início e fim na revisão do lote, **quando** são exibidos, **então** têm o fuso explícito.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-I18N-05 · Estados, atributos do item e pseudônimo traduzidos

**Como** usuário **quero** ver estados, atributos do item e o rótulo de pseudônimo no meu idioma **para** ter uma interface completa e coerente.

- **Prioridade:** Should
- **Regras:** `BR-PRIV-02`
- **Casos de uso:** UC19
- **Features:** F00

**Critérios de aceite**

- **Dado** o estado `LIVE`, **quando** é exibido, **então** aparece "AO VIVO" em pt-BR e "LIVE" em `en` (chave `common:lotState.LIVE`).
- **Dado** atributos `set`, `rarity` e `releaseDate` do item, **quando** são exibidos, **então** os rótulos são traduzidos e o valor original é mantido.
- **Dado** o pseudônimo `7F3A`, **quando** é exibido, **então** aparece "Licitante 7F3A" em pt-BR e "Bidder 7F3A" em `en`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-I18N-06 · API e código sempre em inglês

**Como** avaliador **quero** que código, comentários, testes, banco e respostas da API estejam em inglês **para** manter o código internacional e a UI traduzida em um só lugar.

- **Prioridade:** Should
- **Regras:** —
- **Casos de uso:** —
- **Features:** F00

**Critérios de aceite**

- **Dado** `apps/` e `packages/`, **quando** são inspecionados, **então** não há texto em português.
- **Dado** qualquer resposta da API, **quando** é lida, **então** mensagens, enums e códigos de erro estão em inglês.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

---

## Épico QA — Qualidade e entrega (Quality & Delivery)

Domínio: **testing** · Features: **F11, F12**

| ID | Título | Prioridade | Regras | UC | Features | Status |
|---|---|---|---|---|---|---|
| `US-QA-01` | Toda regra de negócio tem teste automatizado | Must | `BR-QA-01` | — | F12 | 🟡 |
| `US-QA-02` | Testes unitários de back e front | Must | `BR-QA-02`, `BR-QA-03` | — | F12 | ✅ |
| `US-QA-03` | E2E cobrindo todos os casos de uso | Must | `BR-QA-04`, `BR-QA-05` | UC01, UC27 | F12 | ✅ |
| `US-QA-04` | Relógio controlável nos testes | Must | `BR-QA-06` | UC14, UC15 | F12 | ✅ |
| `US-QA-05` | API externa substituível por respostas controladas | Must | `BR-QA-07` | UC06, UC20 | F12, F03 | ✅ |
| `US-QA-06` | Testes independentes e paralelizáveis | Must | `BR-QA-08` | — | F12 | ✅ |
| `US-QA-07` | Tempo real e concorrência com vários usuários | Must | `BR-QA-09` | UC12, UC21, UC26 | F12 | ✅ |
| `US-QA-08` | Adulteração testada pelo banco | Must | `BR-QA-10` | UC18 | F12, F10 | ✅ |
| `US-QA-09` | Um comando para todos os testes e relatório de falhas | Must | `BR-QA-11` | — | F12 | ✅ |
| `US-QA-10` | Turnstile com chaves de teste no E2E | Must | `BR-QA-12`, `BR-SEC-08` | UC27 | F12, F13 | 🟡 |
| `US-QA-11` | Seed de demonstração e comando de reset | Must | — | UC22 | F11 | ✅ |
| `US-QA-12` | Primeiro acesso do avaliador | Must | — | UC22 | F11 | ✅ |
| `US-QA-13` | Deploy público | Must | — | UC22 | F11 | ⬜ |
| `US-QA-14` | README completo | Must | `BR-AUD-06`, `BR-SEC-08` | UC22 | F11 | 🟡 |
| `US-QA-15` | Declaração de uso de IA | Should | — | — | F11 | 🟡 |
| `US-QA-16` | Vídeos de demonstração | Should | — | UC12, UC14, UC18 | F11, F12 | 🟡 |
| `US-QA-17` | Docker Compose (opcional O3) | Could | — | UC22 | F11 | 🟡 |
| `US-QA-18` | Tema claro e escuro (opcional O5) | Could | — | UC25 | F05, F07 | ✅ |
| `US-QA-19` | Contrato compartilhado entre front e back | Must | `BR-QA-01` | — | F00 | ✅ |

### US-QA-01 · Toda regra de negócio tem teste automatizado

**Como** avaliador **quero** que cada BR-* e cada critério de aceite tenha pelo menos um teste automatizado **para** ter rastreabilidade entre regra e verificação.

- **Prioridade:** Must
- **Regras:** `BR-QA-01`
- **Casos de uso:** —
- **Features:** F12

**Critérios de aceite**

- **Dado** as 99 regras `BR-*`, **quando** a matriz de rastreabilidade é gerada, **então** cada regra aponta para pelo menos um teste que a cita.
- **Dado** o código que aplica uma regra, **quando** é inspecionado, **então** o comentário cita o `BR-*` correspondente.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [ ] Validado

### US-QA-02 · Testes unitários de back e front

**Como** avaliador **quero** testes unitários no back (Jest com SWC) e no front (Vitest) **para** validar regras puras com rapidez.

- **Prioridade:** Must
- **Regras:** `BR-QA-02`, `BR-QA-03`
- **Casos de uso:** —
- **Features:** F12

**Critérios de aceite**

- **Dado** `npm test -w @leiloes/api`, **quando** executa, **então** roda Jest com `@swc/jest` e usa banco isolado por suíte a partir de `leiloes_template`.
- **Dado** `npm test -w @leiloes/web`, **quando** executa, **então** roda Vitest com Testing Library, incluindo o teste de paridade i18n.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-03 · E2E cobrindo todos os casos de uso

**Como** avaliador **quero** testes E2E com Playwright para UC01–UC27, sucesso e cada recusa **para** provar o comportamento ponta a ponta.

- **Prioridade:** Must
- **Regras:** `BR-QA-04`, `BR-QA-05`
- **Casos de uso:** UC01, UC27
- **Features:** F12

**Critérios de aceite**

- **Dado** os 27 casos de uso, **quando** a suíte E2E roda, **então** cada caso tem o cenário de sucesso e uma verificação para cada recusa listada.
- **Dado** a execução, **quando** acontece, **então** usa front, back, banco e seed reais; só a API externa e o relógio podem ser controlados.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-04 · Relógio controlável nos testes

**Como** avaliador **quero** controlar o relógio do servidor nos testes sem esperar o tempo real **para** testar prorrogação, fim e agendamento em segundos.

- **Prioridade:** Must
- **Regras:** `BR-QA-06`
- **Casos de uso:** UC14, UC15
- **Features:** F12

**Critérios de aceite**

- **Dado** `POST /api/test/clock` com `advanceMs` 5 minutos, **quando** chamado em TEST_MODE=1, **então** `serverNow` avança 5 minutos e `POST /api/test/run-closer` fecha os lotes vencidos.
- **Dado** a produção, **quando** é inspecionada, **então** os endpoints `/api/test/*` não existem sem TEST_MODE=1.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-05 · API externa substituível por respostas controladas

**Como** avaliador **quero** simular a API externa em modos normal, fora, limite, sem imagem, sem título e item some **para** testar a resiliência sem depender da rede.

- **Prioridade:** Must
- **Regras:** `BR-QA-07`
- **Casos de uso:** UC06, UC20
- **Features:** F12, F03

**Critérios de aceite**

- **Dado** `POST /api/test/catalog` com `{mode:'down'}`, **quando** chamado, **então** as buscas passam a responder `SEARCH_UNAVAILABLE`.
- **Dado** cada modo (`normal`, `down`, `rate_limited`, `no_image`, `no_title`, `missingIds`), **quando** é ativado, **então** o comportamento esperado de UC06 e UC20 é observado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-06 · Testes independentes e paralelizáveis

**Como** avaliador **quero** que cada E2E parta de estado conhecido e crie seus próprios usuários e lotes **para** poder rodar em paralelo sem interferência.

- **Prioridade:** Must
- **Regras:** `BR-QA-08`
- **Casos de uso:** —
- **Features:** F12

**Critérios de aceite**

- **Dado** dois testes E2E rodando juntos, **quando** ambos executam, **então** não compartilham usuários nem lotes e nenhum falha pelo outro.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-07 · Tempo real e concorrência com vários usuários

**Como** avaliador **quero** testes com contextos de navegador separados para tempo real, concorrência e reconexão **para** provar o comportamento multiusuário.

- **Prioridade:** Must
- **Regras:** `BR-QA-09`
- **Casos de uso:** UC12, UC21, UC26
- **Features:** F12

**Critérios de aceite**

- **Dado** dois contextos de navegador A e B na mesma sala, **quando** B dá um lance, **então** a sala de A atualiza sem recarregar.
- **Dado** B e C dando o mesmo lance ao mesmo tempo, **quando** ambos enviam, **então** só um é aceito e o outro vê o novo mínimo.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-08 · Adulteração testada pelo banco

**Como** avaliador **quero** testar a auditoria alterando o banco diretamente **para** provar que a detecção independe da aplicação.

- **Prioridade:** Must
- **Regras:** `BR-QA-10`
- **Casos de uso:** UC18
- **Features:** F12, F10

**Critérios de aceite**

- **Dado** cenários de valor, autor, horário, lance do meio removido, último removido, inserção e troca de ordem, **quando** cada alteração é feita por SQL direto, **então** a auditoria retorna Adulterado e o ponto da quebra esperado em todos.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-09 · Um comando para todos os testes e relatório de falhas

**Como** avaliador **quero** rodar unitários do front, unitários do back e E2E com um comando **para** validar o projeto inteiro rapidamente.

- **Prioridade:** Must
- **Regras:** `BR-QA-11`
- **Casos de uso:** —
- **Features:** F12

**Critérios de aceite**

- **Dado** o comando único de testes, **quando** executa, **então** roda Vitest, Jest e Playwright em sequência.
- **Dado** uma falha de E2E, **quando** ocorre, **então** o relatório inclui screenshot e trace.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-10 · Turnstile com chaves de teste no E2E

**Como** avaliador **quero** usar as chaves de teste do Cloudflare nos E2E **para** cobrir passa, falha e token duplicado.

- **Prioridade:** Must
- **Regras:** `BR-QA-12`, `BR-SEC-08`
- **Casos de uso:** UC27
- **Features:** F12, F13

**Critérios de aceite**

- **Dado** os E2E, **quando** executam, **então** cobrem os cenários passa, falha e duplicado com as chaves de teste e nenhum token real.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [ ] Validado

### US-QA-11 · Seed de demonstração e comando de reset

**Como** avaliador **quero** dados de demonstração prontos e um comando para restaurá-los **para** avaliar o produto sem preparar nada.

- **Prioridade:** Must
- **Regras:** —
- **Casos de uso:** UC22
- **Features:** F11

**Critérios de aceite**

- **Dado** o banco vazio, **quando** o seed roda, **então** existem 1 leiloeiro, 2 licitantes com saldo, um lote Ao vivo com lances e fim distante, um Agendado, um Encerrado com arremate e comprovante e um Encerrado sem lances.
- **Dado** os horários do seed, **quando** são consultados, **então** são relativos ao momento em que o seed rodou.
- **Dado** o comando de reset, **quando** roda, **então** o cenário base é restaurado.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-12 · Primeiro acesso do avaliador

**Como** avaliador **quero** entrar com os usuários de teste do README e percorrer o sistema **para** avaliar o produto no primeiro acesso.

- **Prioridade:** Must
- **Regras:** —
- **Casos de uso:** UC22
- **Features:** F11

**Critérios de aceite**

- **Dado** o README com e-mails e senhas de teste, **quando** o avaliador entra como licitante e como leiloeiro, **então** ambos acessam suas áreas com dados do seed.
- **Dado** o seed, **quando** é percorrido, **então** a vitrine mostra lotes ao vivo, agendado e encerrados.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-13 · Deploy público

**Como** avaliador **quero** acessar o produto por uma URL pública **para** avaliar sem instalar nada.

- **Prioridade:** Must
- **Regras:** —
- **Casos de uso:** UC22
- **Features:** F11

**Critérios de aceite**

- **Dado** a URL pública do README, **quando** é aberta, **então** a aplicação carrega com os dados do seed e as chaves de produção do Turnstile.
- **Dado** os endpoints `/api/test/*`, **quando** são chamados em produção, **então** não existem.

**Status**

- [ ] Implementado
- [ ] Testado (automatizado)
- [ ] Validado

### US-QA-14 · README completo

**Como** avaliador **quero** um README com configuração, usuários de teste, API e limites, técnica de auditoria e como adulterar, decisões ambíguas, limitações, como rodar os testes, chaves Turnstile e roteiro de avaliação **para** reproduzir e avaliar o projeto.

- **Prioridade:** Must
- **Regras:** `BR-AUD-06`, `BR-SEC-08`
- **Casos de uso:** UC22
- **Features:** F11

**Critérios de aceite**

- **Dado** o README, **quando** é revisado, **então** contém todos os itens listados.
- **Dado** as decisões ambíguas, **quando** são lidas, **então** a prorrogação (fim + 2 min, teto de 10 min) e o cancelamento só sem lances estão explicados.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [ ] Validado

### US-QA-15 · Declaração de uso de IA

**Como** avaliador **quero** uma declaração de uso de IA no projeto **para** ter transparência sobre como o código foi produzido.

- **Prioridade:** Should
- **Regras:** —
- **Casos de uso:** —
- **Features:** F11

**Critérios de aceite**

- **Dado** o README ou documento dedicado, **quando** é lido, **então** traz a declaração de uso de IA.

**Status**

- [x] Implementado
- [ ] Testado (automatizado)
- [ ] Validado

### US-QA-16 · Vídeos de demonstração

**Como** avaliador **quero** vídeos gerados dos fluxos principais **para** ver o produto funcionando sem executá-lo.

- **Prioridade:** Should
- **Regras:** —
- **Casos de uso:** UC12, UC14, UC18
- **Features:** F11, F12

**Critérios de aceite**

- **Dado** `npm run demo -w @leiloes/e2e`, **quando** executa, **então** gera os vídeos em `docs/delivery/videos/`.
- **Dado** o índice de vídeos, **quando** é aberto, **então** lista cada vídeo e os UC que ele demonstra.

**Status**

- [ ] Implementado
- [ ] Testado (automatizado)
- [ ] Validado

### US-QA-17 · Docker Compose (opcional O3)

**Como** avaliador **quero** subir o ambiente completo com Docker Compose **para** rodar tudo com um comando.

- **Prioridade:** Could
- **Regras:** —
- **Casos de uso:** UC22
- **Features:** F11

**Critérios de aceite**

- **Dado** o repositório recém-clonado, **quando** `docker compose up` roda, **então** API, web e banco sobem e o seed é aplicado.

**Status**

- [x] Implementado
- [ ] Testado (automatizado)
- [ ] Validado

### US-QA-18 · Tema claro e escuro (opcional O5)

**Como** usuário **quero** alternar entre tema claro e escuro **para** ler com conforto em qualquer ambiente.

- **Prioridade:** Could
- **Regras:** —
- **Casos de uso:** UC25
- **Features:** F05, F07

**Critérios de aceite**

- **Dado** o seletor de tema, **quando** o usuário escolhe escuro, **então** a interface muda via `data-theme` sem recarregar e mantém os contrastes de ganhando, superado e adulterado.
- **Dado** o usuário volta ao site, **quando** ele reabre, **então** o tema escolhido é mantido.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado

### US-QA-19 · Contrato compartilhado entre front e back

**Como** avaliador **quero** um pacote de contrato com tipos, schemas, rotas, eventos, catálogo de erros e constantes de negócio **para** que front e back falem a mesma língua.

- **Prioridade:** Must
- **Regras:** `BR-QA-01`
- **Casos de uso:** —
- **Features:** F00

**Critérios de aceite**

- **Dado** `packages/shared`, **quando** é importado por API e web, **então** ambos usam os mesmos DTOs, rotas, eventos e códigos de erro.
- **Dado** uma regra numérica (2 min, 10 min, 5 s), **quando** é consultada, **então** existe uma única constante em `RULES`.

**Status**

- [x] Implementado
- [x] Testado (automatizado)
- [x] Validado
