# Fluxos e diagramas — Casa Áurea Leilões

> Diagramas em **Mermaid** (blocos de código `mermaid`). Cada diagrama tem uma explicação curta e referências às regras `BR-*` ([requirements.md](requirements.md)), casos de uso `UC*` e histórias `US-*` ([user-stories.md](user-stories.md)). Na importação para o Notion, os blocos aparecem como código Mermaid; veja o [README](README.md) para a dica de renderização.

## Índice

| # | Diagrama | Tipo | Regras principais |
|---|---|---|---|
| 1 | Ciclo de vida do lote | stateDiagram | `BR-LOT-05`, `BR-LOT-07`, `BR-TIME-05` |
| 2 | Cadastro e login | sequenceDiagram | `BR-USER-02`, `BR-USER-03`, `BR-RBAC-04` |
| 3 | Login sob demanda ao dar lance | flowchart | `BR-BID-05`, `BR-USER-03` |
| 4 | Depósito e saldos (total, comprometido, disponível) | flowchart | `BR-WALLET-01` a `BR-WALLET-07` |
| 5 | Ordem de decisão de um lance | flowchart | `BR-BID-01` a `BR-BID-09` |
| 6 | Linha do tempo da prorrogação com teto de 10 min | flowchart | `BR-TIME-01`, `BR-TIME-02` |
| 7 | Liquidação (encerramento) | sequenceDiagram | `BR-SETTLE-01` a `BR-SETTLE-06` |
| 8 | Auditoria à prova de adulteração (cadeia de hashes) | flowchart | `BR-AUD-01` a `BR-AUD-08` |
| 9 | Fluxo do leiloeiro | flowchart | `BR-LOT-01` a `BR-LOT-11` |
| 10 | Tempo real x consulta periódica | flowchart | `BR-PERF-01` a `BR-PERF-06` |
| 11 | Reconexão da sala ao vivo | sequenceDiagram | `BR-PERF-03`, `BR-TIME-04` |
| 12 | Turnstile: token de escrita x passe de leitura | sequenceDiagram | `BR-SEC-01` a `BR-SEC-09` |
| 13 | Comportamento com a API externa fora do ar | flowchart | `BR-EXT-01` a `BR-EXT-04` |
| 14 | Troca de idioma (i18n) | flowchart | regra dura 2 do `CLAUDE.md` |
| 15 | Mapa de domínios e dependências | flowchart | arquitetura |

---

## 1. Ciclo de vida do lote

```mermaid
stateDiagram-v2
    [*] --> SCHEDULED: publicar com Agendar
    [*] --> LIVE: publicar com Começar agora
    SCHEDULED --> LIVE: relógio do servidor chega ao início
    SCHEDULED --> CANCELLED: leiloeiro cancela
    LIVE --> LIVE: lance aceito na janela, fim +2 min
    LIVE --> CANCELLED: leiloeiro cancela, só se 0 lances
    LIVE --> ENDED: relógio chega ao fim vigente
    ENDED --> [*]
    CANCELLED --> [*]
```

**Explicação.** O estado do lote é sempre calculado pelo relógio do servidor: *Agendado* antes do início, *Ao vivo* entre início (inclusivo) e fim vigente (exclusivo), *Encerrado* a partir do fim vigente. *Cancelado* prevalece sobre os demais e só é possível enquanto o lote não recebeu lances. Ao encerrar, o resultado é `SOLD` (com líder) ou `UNSOLD` (sem lances). Transições por tempo acontecem sem ninguém conectado.

- Regras: `BR-LOT-05`, `BR-LOT-06`, `BR-LOT-07`, `BR-LOT-08`, `BR-TIME-05`, `BR-BID-01`.
- Casos de uso: UC08, UC10, UC15 · Histórias: `US-LOT-07`, `US-LOT-08`, `US-LOT-09`, `US-SET-01`.

---

## 2. Cadastro e login

```mermaid
sequenceDiagram
    actor V as Visitante
    participant W as Web
    participant A as API
    participant DB as Banco

    V->>W: abre /cadastro
    W->>A: GET /auth/roles
    A-->>W: papéis com publicSignup (bidder, auctioneer)
    V->>W: preenche nome, e-mail, senha e papel
    W->>A: POST /auth/register
    A->>DB: e-mail já existe?
    alt e-mail novo e dados válidos
        A->>DB: cria usuário com um papel
        A-->>W: 201 PublicUser + cookie session
        W-->>V: já logado, vai ao destino de origem ou à Home
    else e-mail repetido
        A-->>W: 409 EMAIL_ALREADY_REGISTERED
        W-->>V: erro junto do campo e-mail
    else dados inválidos
        A-->>W: 400 VALIDATION_FAILED com fields
        W-->>V: erro por campo
    end

    V->>W: abre /entrar e envia e-mail e senha
    W->>A: POST /auth/login
    alt credenciais corretas
        A-->>W: PublicUser + cookie session (JWT, 7 dias)
        W->>A: GET /auth/me
        A-->>W: usuário e permissões
        W-->>V: menus conforme permissões
    else credenciais erradas
        A-->>W: 401 INVALID_CREDENTIALS
        W-->>V: mensagem única, sem dizer qual campo errou
    end
```

**Explicação.** O cadastro oferece apenas papéis com `publicSignup` ligado e cria uma conta com **um** papel. O login devolve uma sessão em cookie `httpOnly`; a interface lê `GET /auth/me` para montar menus a partir das **permissões** (nunca do nome do papel). Não há recuperação de senha. Em todas as chamadas de escrita, o front também envia o token do Turnstile (ver diagrama 12).

- Regras: `BR-USER-01` a `BR-USER-04`, `BR-RBAC-04`, `BR-RBAC-06`, `BR-SEC-09`.
- Casos de uso: UC01, UC02, UC03 · Histórias: `US-AUTH-01` a `US-AUTH-10`.

---

## 3. Login sob demanda ao dar lance

```mermaid
flowchart TD
    A(["Visitante abre a sala do lote"]) --> B["Lê lance atual, histórico e cronômetro, sem login"]
    B --> C["Digita R$ 120,00 no campo de lance"]
    C --> D{"Está logado?"}
    D -- "Sim" --> E["Envia o lance, ver diagrama 5"]
    D -- "Não" --> F["Botão mostra Entrar para dar lance"]
    F --> G["Vai ao login e guarda a origem e o valor"]
    G --> H{"Login ou cadastro com sucesso?"}
    H -- "Não" --> G
    H -- "Sim" --> I["Volta à mesma sala com R$ 120,00 preenchido"]
    I --> J["Pessoa confirma o lance manualmente"]
    J --> E
```

**Explicação.** O produto só pede login no momento do lance. O valor digitado é preservado na ida e na volta, mas o lance **não** é enviado automaticamente: a pessoa confirma depois de voltar à sala. Leiloeiros logados não veem o formulário de lance.

- Regras: `BR-BID-05`, `BR-USER-03`, `BR-PERF-03`.
- Casos de uso: UC11, UC02 · Histórias: `US-AUTH-12`, `US-BID-05`, `US-RT-03`.

---

## 4. Depósito e saldos (total, comprometido, disponível)

```mermaid
flowchart LR
    S0["Início
    total 0
    comprometido 0
    disponível 0"] -->|"Depósito R$ 500,00"| S1["total 500
    comprometido 0
    disponível 500"]
    S1 -->|"A lidera com R$ 200,00"| S2["total 500
    comprometido 200
    disponível 300"]
    S2 -->|"B cobre com R$ 210,00, valor de A liberado"| S3["total 500
    comprometido 0
    disponível 500"]
    S3 -->|"A volta a liderar com R$ 220,00 e vence"| S4["total 500
    comprometido 220
    disponível 280"]
    S4 -->|"Liquidação, débito do arremate"| S5["total 280
    comprometido 0
    disponível 280"]
```

**Explicação.** `disponível = total − comprometido` (`BR-WALLET-01`). Um depósito válido (> 0, até 2 casas decimais) aumenta o total na hora. Ao liderar, o valor do lance atual fica **comprometido**; ao ser superado, volta ao disponível no mesmo instante; ao vencer, a liquidação tira o valor do comprometido **e** do total. Um lance só é aceito se o valor **integral** couber no disponível, e nenhum saldo fica negativo, mesmo com lances simultâneos em lotes diferentes (a transação bloqueia o lote e depois as carteiras, em ordem de `userId`). Cada movimento vira uma linha no extrato.

Exemplo do critério de aceite da F02: depositar 500 dá 500/0/500; liderar com 200 dá 500/200/300; ser superado volta a 500/0/500; arrematar 200 deixa total 300.

| Movimento | Tipo no extrato |
|---|---|
| Depósito simulado | `DEPOSIT` |
| Lance líder aceito | `COMMIT` |
| Lance superado | `RELEASE` |
| Arremate (vencedor) | `SETTLEMENT_DEBIT` |
| Arremate (leiloeiro) | `SETTLEMENT_CREDIT` |

- Regras: `BR-WALLET-01` a `BR-WALLET-08`, `BR-SETTLE-01`.
- Casos de uso: UC04, UC05, UC13 · Histórias: `US-WAL-01` a `US-WAL-09`.

---

## 5. Ordem de decisão de um lance

```mermaid
flowchart TD
    A(["POST /lots/:id/bids com valor e idempotencyKey"]) --> I{"idempotencyKey já processada?"}
    I -- "Sim" --> I1["Devolve o resultado original, sem novo lance"]
    I -- "Não" --> V{"Valor válido? maior que 0, até 2 casas"}
    V -- "Não" --> E0["Recusa BID_INVALID_AMOUNT"]
    V -- "Sim" --> L{"Logado?"}
    L -- "Não" --> E1["Recusa AUTH_REQUIRED"]
    L -- "Sim" --> P{"Tem a permissão bid.place?"}
    P -- "Não" --> E2["Recusa BID_AUCTIONEER_NOT_ALLOWED ou FORBIDDEN"]
    P -- "Sim" --> LOCK["Abre transação e bloqueia a linha do lote, depois as carteiras"]
    LOCK --> S{"Estado do lote pelo relógio do servidor"}
    S -- "Cancelado" --> E3["Recusa BID_LOT_CANCELLED"]
    S -- "Agendado" --> E4["Recusa BID_LOT_NOT_STARTED com startsAt"]
    S -- "Encerrado, agora ≥ fim vigente" --> E5["Recusa BID_LOT_ENDED"]
    S -- "Ao vivo" --> W{"O usuário já é o líder?"}
    W -- "Sim" --> E6["Recusa BID_ALREADY_LEADING com currentBidCents"]
    W -- "Não" --> M{"Valor ≥ mínimo? inicial ou atual + incremento"}
    M -- "Não" --> E7["Recusa BID_BELOW_MINIMUM com minNextBidCents"]
    M -- "Sim" --> B{"Valor cabe no disponível?"}
    B -- "Não" --> E8["Recusa BID_INSUFFICIENT_BALANCE com availableCents e missingCents"]
    B -- "Sim" --> OK["Aceita o lance"]
    OK --> OK1["Grava lance com seq e horário do servidor"]
    OK1 --> OK2["Compromete o valor do novo líder e libera o do líder anterior"]
    OK2 --> OK3{"Restam ≤ 2 min e total prorrogado < 10 min?"}
    OK3 -- "Sim" --> OK4["Novo fim = fim atual + 2 min e registra EXTENSION"]
    OK3 -- "Não" --> OK5["Fim não muda"]
    OK4 --> OK6["Registra BID na cadeia de auditoria"]
    OK5 --> OK6
    OK6 --> OK7["Commit e depois emite eventos lot:bid, lot:extended, lot:outbid e wallet:updated"]
    E0 --> R["Nada é gravado: sem histórico, sem auditoria, sem saldo"]
    E1 --> R
    E2 --> R
    E3 --> R
    E4 --> R
    E5 --> R
    E6 --> R
    E7 --> R
    E8 --> R
```

**Explicação.** Cada lance é aceito ou recusado com **um único motivo**: o primeiro que falha na ordem **login e papel → estado do lote → já está ganhando → abaixo do mínimo → saldo insuficiente**, com o valor inválido validado antes de tudo (`BR-BID-07`). A recusa nunca entra no histórico nem mexe em saldo. Lances simultâneos passam um por vez pela trava do lote; o segundo é reavaliado contra o novo lance atual (ex.: B e C enviam R$ 120,00 com atual R$ 110,00, só o primeiro entra e o outro recebe mínimo R$ 130,00). A repetição da mesma `idempotencyKey` devolve o resultado original.

- Regras: `BR-BID-01` a `BR-BID-11`, `BR-WALLET-03` a `BR-WALLET-06`, `BR-TIME-01`, `BR-TIME-02`, `BR-AUD-07`.
- Casos de uso: UC12, UC13, UC14 · Histórias: `US-BID-01` a `US-BID-14`.

---

## 6. Linha do tempo da prorrogação (anti-sniping) com teto de 10 min

```mermaid
flowchart LR
    T0["Fim original 12:00:00
    prorrogado 0 min"] -->|"lance 11:58:30, restam 1:30"| T1["Fim 12:02:00
    prorrogado 2 min"]
    T1 -->|"lance 12:00:30"| T2["Fim 12:04:00
    prorrogado 4 min"]
    T2 -->|"lance 12:02:30"| T3["Fim 12:06:00
    prorrogado 6 min"]
    T3 -->|"lance 12:04:30"| T4["Fim 12:08:00
    prorrogado 8 min"]
    T4 -->|"lance 12:06:30"| T5["Fim 12:10:00
    prorrogado 10 min, teto"]
    T5 -->|"lance 12:08:30, aceito sem nova prorrogação"| T6["Fim continua 12:10:00"]
    T6 -->|"lance 12:10:00"| T7["Recusado
    BID_LOT_ENDED"]
```

Tabela do mesmo exemplo (lote com fim original 12:00:00):

| Lance recebido às | Tempo restante | Efeito | Novo fim vigente | Prorrogado (total) |
|---|---|---|---|---|
| 11:55:00 | 5:00 | Fora da janela: fim não muda | 12:00:00 | 0 min |
| 11:58:30 | 1:30 | Dentro da janela: fim + 2 min | 12:02:00 | 2 min |
| 12:00:30 | 1:30 | Fim + 2 min | 12:04:00 | 4 min |
| 12:02:30 | 1:30 | Fim + 2 min | 12:06:00 | 6 min |
| 12:04:30 | 1:30 | Fim + 2 min | 12:08:00 | 8 min |
| 12:06:30 | 1:30 | Fim + 2 min (atinge o teto) | 12:10:00 | 10 min |
| 12:08:30 | 1:30 | Lance aceito, mas o teto foi atingido: fim não muda | 12:10:00 | 10 min |
| 12:10:00 | 0:00 | Fim é exclusivo: lance recusado (`BID_LOT_ENDED`) | 12:10:00 | 10 min |

**Explicação.** Um lance aceito com **2 minutos ou menos** restantes soma 2 minutos ao fim **vigente** (opção B: fim atual + 2 min, não "reinicia" o relógio). A soma de todas as prorrogações de um lote não passa de 10 minutos, ou seja, no máximo 5 prorrogações. Depois do teto, lances dentro da janela continuam sendo aceitos, mas o fim não muda. Cada prorrogação é um evento `EXTENSION` na cadeia de auditoria e a sala avisa com o selo "+2 min". O encerramento e a liquidação ocorrem no fim vigente.

- Regras: `BR-TIME-01`, `BR-TIME-02`, `BR-TIME-03`, `BR-TIME-04`, `BR-AUD-07`, `BR-BID-01`.
- Casos de uso: UC14, UC15 · Histórias: `US-BID-15` a `US-BID-18`, `US-SET-05`.

---

## 7. Liquidação (encerramento)

```mermaid
sequenceDiagram
    participant J as Job de fechamento (a cada 1 s e no boot)
    participant S as SettlementService
    participant DB as Banco
    participant P as PaymentsService
    participant AU as AuditService
    participant RT as RealtimeService

    J->>S: closeDueLots()
    S->>DB: busca lotes com fim vigente ≤ agora e ainda abertos
    loop para cada lote vencido
        S->>DB: BEGIN e SELECT lote FOR UPDATE
        S->>DB: lote já fechado?
        alt já fechado
            S-->>J: ignora (idempotente)
        else há lance líder
            S->>P: settle(winnerId, sellerId, valor final)
            P->>DB: trava carteiras em ordem crescente de userId
            P->>DB: vencedor comprometido −= valor e total −= valor, SETTLEMENT_DEBIT
            P->>DB: leiloeiro total += valor, SETTLEMENT_CREDIT
            S->>AU: append(CLOSED, outcome SOLD, vencedor, valor final)
            AU->>DB: grava elo da cadeia e atualiza chainHead
            S->>DB: marca lote ENDED/SOLD e cria comprovante com código imprevisível e chainHead
        else sem lances
            S->>AU: append(CLOSED, outcome UNSOLD)
            S->>DB: marca lote ENDED/UNSOLD, sem comprovante e sem movimentação
        end
        S->>DB: COMMIT (tudo ou nada)
        S->>RT: lot:closed, wallet:updated (vencedor e leiloeiro)
    end
```

**Explicação.** O fechamento roda por um job periódico (1 s), no boot do servidor (recupera lotes vencidos durante uma queda) e pelo endpoint de teste `run-closer`. Cada lote é processado em **uma transação** com o lote bloqueado: débito do vencedor, crédito ao leiloeiro (100%, sem comissão), resultado, evento de fechamento na auditoria e comprovante acontecem juntos ou nenhum acontece. Rodar duas vezes não liquida duas vezes. Não falha por saldo, porque o valor já estava comprometido. Eventos para a interface só saem **depois** do commit.

- Regras: `BR-SETTLE-01` a `BR-SETTLE-07`, `BR-TIME-05`, `BR-WALLET-08`, `BR-AUD-04`.
- Casos de uso: UC15, UC16, UC17, UC09 · Histórias: `US-SET-01` a `US-SET-12`.

---

## 8. Auditoria à prova de adulteração (cadeia de hashes)

### 8.1 Como a cadeia é gravada

```mermaid
flowchart LR
    G["Elo 1
    seq 1, tipo BID
    prevHash vazio
    hash H1"] --> E2["Elo 2
    seq 2, tipo BID
    prevHash H1
    hash H2"]
    E2 --> E3["Elo 3
    seq 3, tipo EXTENSION
    prevHash H2
    hash H3"]
    E3 --> E4["Elo 4
    seq 4, tipo BID
    prevHash H3
    hash H4"]
    E4 --> F["Elo 5
    seq 5, tipo CLOSED
    prevHash H4
    hash H5"]
    F --> HEAD[("chainHead do lote = H5")]
    HEAD -.-> REC["Impressão digital no comprovante = H5"]
```

### 8.2 Como a verificação é refeita a cada acesso

```mermaid
flowchart TD
    A(["GET /lots/:id/audit, sem login"]) --> B["Lê os elos do lote em ordem de seq"]
    B --> C["Para cada elo recalcula HMAC-SHA256 do JSON canônico com o segredo do servidor"]
    C --> D{"Hash recalculado = hash gravado?"}
    D -- "Não" --> X["Primeiro seq divergente = ponto da quebra"]
    D -- "Sim" --> E{"prevHash = hash do elo anterior e seq sem lacunas?"}
    E -- "Não" --> X
    E -- "Sim" --> F{"Há mais elos?"}
    F -- "Sim" --> C
    F -- "Não" --> G{"Hash do último elo = chainHead do lote?"}
    G -- "Não" --> X2["Últimos lances removidos ou chainHead alterado"]
    G -- "Sim" --> OK["Selo Íntegro, com horário da verificação"]
    X --> BAD["Selo Adulterado, indica a partir de qual seq a sequência não é confiável"]
    X2 --> BAD
```

**Explicação.** A técnica escolhida é uma **cadeia de hashes com HMAC** (explicação completa e passo a passo para adulterar no README de entrega). Cada evento do lote (lance, prorrogação, cancelamento, fechamento) recebe `seq`, `prevHash` e `hash`, onde o hash é um HMAC-SHA256 do conteúdo canônico do evento mais o hash anterior, usando um segredo que só o servidor conhece. Por isso:

| Adulteração feita direto no banco | Por que é detectada |
|---|---|
| Alterar valor, autor ou horário de um lance | O hash recalculado deixa de coincidir com o gravado; quem altera não consegue recalcular sem o segredo |
| Remover um lance do meio | Buraco em `seq` e `prevHash` do elo seguinte não confere |
| Inserir um lance depois | `seq` ou `prevHash` inconsistente |
| Trocar a ordem | `seq`/`prevHash` deixam de encadear |
| Remover os **últimos** lances | O último elo restante não bate com o `chainHead` do lote (e com a impressão digital do comprovante) |

O selo **nunca é guardado**: é recalculado a cada acesso. A página é pública (sem login), independe da API externa e mostra apenas pseudônimos.

- Regras: `BR-AUD-01` a `BR-AUD-08`, `BR-PRIV-01`, `BR-PRIV-02`, `BR-SETTLE-06`.
- Casos de uso: UC18, UC19, UC17 · Histórias: `US-AUD-01` a `US-AUD-16`.

---

## 9. Fluxo do leiloeiro

```mermaid
flowchart TD
    P(["Leiloeiro logado abre /painel"]) --> N["Novo lote"]
    N --> Q["1. Buscar item na API, Scryfall"]
    Q --> Q1{"Resultado da busca"}
    Q1 -- "Itens" --> Q2["Escolhe um item que não esteja Em leilão"]
    Q1 -- "API fora, SEARCH_UNAVAILABLE" --> Q3["Aviso e itens já consultados"]
    Q1 -- "Limite, SEARCH_RATE_LIMITED" --> Q4["Aviso com tempo de espera"]
    Q3 --> Q2
    Q2 --> C["2. Condições: lance inicial, incremento, início e fim"]
    C --> C1{"Validação por campo"}
    C1 -- "Erro" --> C2["VALIDATION_FAILED junto do campo"]
    C2 --> C
    C1 -- "Ok" --> R["3. Revisão: resumo, fuso explícito, aviso de que não pode editar"]
    R --> M{"Começar agora ou Agendar?"}
    M -- "Agora" --> PUB["Publicar"]
    M -- "Agendar" --> PUB
    PUB --> PUB1{"Resposta"}
    PUB1 -- "Início já passou" --> C
    PUB1 -- "LOT_ITEM_ALREADY_AUCTIONED ou ITEM_UNAVAILABLE" --> Q
    PUB1 -- "Criado" --> ST{"Estado inicial"}
    ST -- "Agora" --> LIVE["Ao vivo"]
    ST -- "Agendado" --> SCH["Agendado e abre sozinho no horário"]
    SCH --> LIVE
    LIVE --> Z{"Há lances?"}
    SCH --> CAN
    Z -- "Não" --> CAN["Pode Cancelar, com confirmação"]
    Z -- "Sim" --> NOC["Cancelar desativado, LOT_CANCEL_HAS_BIDS"]
    CAN --> CX["Lote Cancelado, sai da vitrine"]
    LIVE --> ENDED["Encerrado no fim vigente"]
    NOC --> ENDED
    ENDED --> RES["Painel mostra Arrematado por R$ X ou Sem lances, e o total recebido"]
```

**Explicação.** O leiloeiro percorre três etapas: buscar item, definir condições e revisar/publicar. Não existe rascunho nem edição depois de publicar. A criação do lote copia o item completo e garante, de forma indivisível, que o mesmo item não esteja em outro lote Agendado ou Ao vivo. Depois de publicado, só pode cancelar enquanto não houver lances; se um lance entrar com o modal aberto, a operação é recusada. Ao final, o painel mostra o resultado por lote e o total recebido.

- Regras: `BR-LOT-01` a `BR-LOT-11`, `BR-EXT-03`, `BR-SETTLE-07`, `BR-WALLET-08`.
- Casos de uso: UC06, UC07, UC08, UC09, UC23 · Histórias: `US-CAT-01` a `US-CAT-06`, `US-LOT-01` a `US-LOT-13`, `US-SET-12`.

---

## 10. Tempo real x consulta periódica (isolamento de leitura e escrita)

```mermaid
flowchart LR
    subgraph Clientes
        L["Licitante logado"]
        V["Visitante, só leitura"]
        VIT["Vitrine, para todos"]
    end

    subgraph API["API NestJS"]
        W["Caminho de escrita
        POST /lots/:id/bids"]
        R["Caminho de leitura pública
        GET /lots/:id, /audit, /receipts"]
        G["Gateway Socket.IO"]
        RS["RealtimeService"]
    end

    DB[("PostgreSQL")]

    L -->|"lance, com token Turnstile"| W
    L <-->|"socket: lot:snapshot, lot:bid, lot:extended, wallet:updated, lot:outbid"| G
    V -->|"consulta a cada 5 s"| R
    VIT -->|"consulta a cada 10 s"| R
    W -->|"transação: trava lote e carteiras"| DB
    W -->|"depois do commit"| RS
    RS --> G
    R -->|"só leitura, sem travas"| DB
```

**Explicação.** Dois caminhos separados. Quem está **logado na sala** usa socket (meta de atualização ≤ 2 s). **Visitantes** e a **vitrine** usam consulta periódica (5 s na sala e 10 s na vitrine) e nunca abrem socket. A leitura pública não usa as travas da transação de lance, então muitos visitantes (ou páginas públicas de auditoria e comprovante) não atrasam nem derrubam lances de licitantes; se a leitura pública falhar, apenas a visualização é afetada. Eventos só são emitidos depois do commit, e o cliente ignora eventos repetidos ou fora de ordem usando `seq` e `serverNow`.

- Regras: `BR-PERF-01` a `BR-PERF-06`, `BR-TIME-04`.
- Casos de uso: UC11, UC13, UC21, UC26 · Histórias: `US-RT-01` a `US-RT-10`.

---

## 11. Reconexão da sala ao vivo

```mermaid
sequenceDiagram
    actor A as Licitante A
    participant W as Web (sala)
    participant G as Gateway Socket.IO
    participant API as API

    A->>W: abre a sala do lote
    W->>G: conecta (cookies session e ts_pass)
    G-->>W: conexão aceita
    W->>G: lot:join com lotId
    G-->>W: lot:snapshot (estado completo com viewer)
    G-->>W: lot:bid, lot:extended, lot:closed e outros eventos
    Note over W,G: Conexão cai
    W-->>A: faixa Reconectando, campo e botão de lance desativados
    W->>W: cronômetro segue o relógio do servidor
    W->>G: reconecta automaticamente
    W->>G: lot:join de novo
    G-->>W: lot:snapshot (estado completo)
    W-->>A: faixa some, lance reativado, histórico ressincronizado
    A->>API: POST /lots/:id/bids
    API-->>W: PlaceBidResult (já conta como atualização)
```

**Explicação.** Durante a queda a tela mostra "Reconectando…" e **não deixa dar lance** (evita decidir com estado desatualizado). Ao reconectar, o cliente entra de novo na sala e recebe o estado completo, sem depender de eventos perdidos. O handshake exige sessão e `ts_pass` válidos; sem eles a conexão é recusada.

- Regras: `BR-PERF-03`, `BR-TIME-04`, `BR-SEC-05`.
- Casos de uso: UC21 · Histórias: `US-RT-02`, `US-RT-06`, `US-RT-07`.

---

## 12. Turnstile: token de escrita x passe de leitura

```mermaid
sequenceDiagram
    participant B as Navegador (widget invisível)
    participant W as Web
    participant A as API (SecurityGuard)
    participant CF as Cloudflare siteverify

    Note over B,CF: Passe de leitura (GET e socket)
    B->>W: abre qualquer página
    W->>B: widget invisível gera token
    W->>A: POST /api/turnstile/verify com token
    A->>CF: siteverify(token, segredo)
    CF-->>A: sucesso
    A-->>W: 204 + cookie ts_pass (assinado, 4 min)
    W->>A: GET /lots (cookie ts_pass)
    A-->>W: 200 dados
    W->>W: renova o passe antes de vencer

    Note over B,CF: Token de escrita (POST, PUT, PATCH, DELETE)
    W->>B: pede token novo para a ação (ex.: lance)
    B-->>W: token novo
    W->>A: POST /lots/:id/bids com cabeçalho cf-turnstile-response
    A->>CF: siteverify(token, segredo)
    alt token válido e inédito
        CF-->>A: sucesso
        A-->>W: segue para a regra de negócio
    else ausente, vencido, reutilizado ou reprovado
        CF-->>A: falha
        A-->>W: 403 TURNSTILE_FAILED
        W-->>B: tela simples com Tentar de novo
    else Cloudflare indisponível
        A-->>W: 403 TURNSTILE_FAILED (falha fechada)
    end
    W->>B: renova o token depois de usar
```

**Explicação.** O Turnstile roda em **modo invisível** em todas as rotas. **Escritas** carregam um token **novo e de uso único** (validade de 5 min) no cabeçalho `cf-turnstile-response`; o front pede outro depois de cada uso. **Leituras e o socket** usam um **passe de leitura** (cookie `ts_pass` assinado, 4 min) emitido por `POST /api/turnstile/verify`, renovado antes de vencer, para não validar cada GET. Qualquer falha resulta em `TURNSTILE_FAILED`, e se o Cloudflare estiver fora todas as rotas são recusadas (falha fechada). Rotas isentas: `GET /api/health`, `POST /api/turnstile/verify` e `/api/test/*` (somente com `TEST_MODE=1`). Em dev e E2E são usadas as chaves de teste do Cloudflare.

- Regras: `BR-SEC-01` a `BR-SEC-09`, `BR-QA-12`.
- Casos de uso: UC27 · Histórias: `US-SEC-01` a `US-SEC-09`, `US-QA-10`.

---

## 13. Comportamento com a API externa fora do ar

```mermaid
flowchart TD
    EXT{"API externa Scryfall"} -->|"OK"| NORMAL["Tudo funciona normalmente"]
    EXT -->|"Fora do ar ou limite"| OUT["Falha na busca de itens"]
    OUT --> S1["Painel do leiloeiro: aviso SEARCH_UNAVAILABLE ou SEARCH_RATE_LIMITED"]
    S1 --> S2["Itens já consultados, cache, continuam escolhíveis"]
    S2 --> S3{"Item ainda disponível na origem ao publicar?"}
    S3 -- "Sim ou em cache" --> S4["Lote criado com cópia completa"]
    S3 -- "Não" --> S5["ITEM_UNAVAILABLE e nenhum lote é criado"]
    OUT --> OK1["Vitrine, salas e lances usam a cópia guardada no lote"]
    OUT --> OK2["Carteira e extrato"]
    OUT --> OK3["Auditoria pública"]
    OUT --> OK4["Comprovante público"]
    OK1 --> IMG{"Imagem externa carrega?"}
    IMG -- "Não" --> IMG1["Mostra imagem padrão"]
    IMG -- "Sim" --> IMG2["Mostra a imagem"]
```

**Explicação.** Os dados do item são **copiados para o lote** na criação. Por isso vitrine, sala, lances, carteira, auditoria e comprovante **não dependem** da API externa. A falha ou o limite de requisições afeta **somente a busca** do painel do leiloeiro, que avisa e oferece os itens já consultados. Se a imagem externa falhar, o front usa uma imagem padrão. No teste, o modo do catálogo simulado (`normal`, `down`, `rate_limited`, `no_image`, `no_title`, `missingIds`) reproduz cada cenário.

- Regras: `BR-EXT-01` a `BR-EXT-06`, `BR-AUD-08`, `BR-LOT-01`.
- Casos de uso: UC06, UC17, UC20 · Histórias: `US-CAT-04`, `US-CAT-05`, `US-CAT-08`, `US-CAT-09`, `US-CAT-10`, `US-AUD-09`, `US-SET-09`.

---

## 14. Troca de idioma (i18n)

```mermaid
flowchart TD
    START(["Primeiro acesso"]) --> LS{"Existe locale em localStorage?"}
    LS -- "Sim" --> USE["Usa o idioma salvo"]
    LS -- "Não" --> BR{"Idioma do navegador é en ou pt-BR?"}
    BR -- "Sim" --> USE
    BR -- "Não" --> FB["Fallback para en"]
    FB --> USE
    USE --> UI["Interface renderizada com os arquivos de locale"]
    UI --> SW["Usuário aciona o seletor de idioma"]
    SW --> CH["i18next muda o idioma sem recarregar"]
    CH --> SAVE["Salva a escolha em localStorage locale"]
    SAVE --> FMT["Intl reformata moeda BRL, datas e números"]
    FMT --> ERR["Erros da API continuam em inglês e são traduzidos pelo code"]
    ERR --> UI
```

**Explicação.** A interface é bilíngue (`en` e `pt-BR`); o código e as respostas da API são sempre em inglês. O idioma inicial vem do navegador (fallback `en`), a troca é imediata e persiste em `localStorage('locale')`. Textos ficam em arquivos de locale por domínio, e um teste de paridade impede chave faltando em um dos idiomas. Mensagens de recusa são traduzidas pelo `code` do erro (`errors.<CODE>`) com os dados (`data`) interpolados; estados, atributos de item e pseudônimo também usam chaves. Moeda e datas usam `Intl` no idioma ativo.

- Regras: regras duras 1 e 2 do `CLAUDE.md`, `BR-LOT-04` (fuso explícito).
- Histórias: `US-I18N-01` a `US-I18N-06`, `US-BID-19`.

---

## 15. Mapa de domínios e dependências

```mermaid
flowchart TD
    auctions["auctions
    lotes, lances, liquidação, comprovantes"] --> payments["payments
    carteira e extrato"]
    auctions --> audit["audit
    cadeia de hashes"]
    auctions --> catalog["catalog
    API externa e cache"]
    auctions --> realtime["realtime
    Socket.IO e RealtimeService"]
    payments --> realtime
    realtime --> auth["auth
    cadastro, sessão, RBAC"]
    realtime --> auctions
    testing["testing
    endpoints de teste"] --> auctions
    security["security
    Turnstile"] --> kernel["kernel compartilhado"]
    auth --> kernel
    payments --> kernel
    catalog --> kernel
    audit --> kernel
```

**Explicação.** Arquitetura em monolito modular com um domínio por responsabilidade. Setas indicam "depende de". `auctions` é o único domínio que orquestra os demais, e domínios conversam por serviços exportados, nunca pelos repositórios uns dos outros. A seta de `realtime` para `auctions` é somente de leitura: o gateway usa o *read model* (`LotsReadService`) para montar os snapshots, conforme a tabela de domínios do `CLAUDE.md`; nenhuma regra de escrita volta por ela. Qualquer domínio pode ser extraído para um serviço próprio porque tem tabelas, interface de serviço e rotas isoladas. Documentação técnica detalhada em `docs/engineering/architecture.md`.
