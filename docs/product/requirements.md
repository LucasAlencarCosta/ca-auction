# Casa Áurea Leilões — Requisitos e regras de negócio (versão de implementação)

> Nomenclatura: regras `BR-*` (business rules). Identificadores de código, rotas, permissões e papéis estão em INGLÊS (`bidder`, `auctioneer`, `bid.place`...). Mapeamento PT→EN em `docs/product/glossary.md`.

Fonte original: documento "Casa de Leilões Online — Especificação funcional" (Claude Docs). Esta cópia reúne as regras e features
finais, já com as decisões do time. Em conflito, vale esta versão e `packages/shared` (código). Cada regra tem um código BR-… (business rule) para citar em
commits, testes e revisões.

## 1. Produto
Casa de leilões online de **itens colecionáveis** (cartas, via API pública Scryfall). Um **leiloeiro** monta lotes a partir de itens da API;
**licitantes** depositam saldo simulado, dão lances ao vivo e, se vencem, recebem um **comprovante** compartilhável. Qualquer pessoa, sem login,
pode **auditar** o histórico de lances de um lote e ver se foi adulterado. Deploy público e README detalhado são obrigatórios.
Fora de escopo: nota fiscal, revenda entre usuários, app nativo, recuperação de senha, cancelamento de lote com lances (descartado).

Papéis: **Visitante** (sem login: vitrine, sala em leitura, auditoria, comprovante), **Licitante**, **Leiloeiro** (papéis são conjuntos de permissões; ver BR-RBAC).
Estados de lote: **Agendado** (antes do início) → **Ao vivo** (início ≤ agora < fim vigente) → **Encerrado** (arrematado ou sem vencedor); **Cancelado** (só sem lances; sai da vitrine).
Saldo: total, comprometido (soma dos lances com que lidera), disponível = total − comprometido. Valores em centavos, moeda BRL.

## 2. Regras de negócio

### Conta e acesso (BR-USER)
- BR-USER-01 Dois papéis distintos: leiloeiro (cria/gerencia os próprios lotes, não dá lances) e licitante (deposita, dá lances, arremata).
- BR-USER-02 Cadastro com nome de exibição, e-mail, senha, escolhendo entre papéis liberados para cadastro público (BR-RBAC-04). Um e-mail = uma conta = um papel.
- BR-USER-03 Login mantém sessão. Áreas restritas exigem login e papel correto; acesso indevido mostra mensagem clara e leva a destino útil.
- BR-USER-04 Sem recuperação de senha.

### Carteira (BR-WALLET)
- BR-WALLET-01 Disponível = total − comprometido.
- BR-WALLET-02 Depósito simulado: valor > 0, 2 casas, creditado de imediato no total. Sem pagamento real.
- BR-WALLET-03 Ao liderar um lote, o valor do lance atual fica comprometido.
- BR-WALLET-04 Ao ser superado, o valor volta ao disponível imediatamente.
- BR-WALLET-05 Lance só é aceito se o valor INTEGRAL couber no disponível no momento do lance (valor já liberado ao ser superado no mesmo lote conta como disponível).
- BR-WALLET-06 Total e disponível nunca ficam negativos, mesmo com lances simultâneos em lotes diferentes.
- BR-WALLET-07 Todo movimento (depósito, comprometimento, liberação, débito de arremate, crédito ao leiloeiro) aparece no extrato com data, tipo e valor.
- BR-WALLET-08 O leiloeiro recebe o crédito dos arremates; o painel mostra o total recebido.
  - **Decisão registrada (BR-WALLET-07/08):** o crédito do leiloeiro é gravado no extrato (`SETTLEMENT_CREDIT`), mas o leiloeiro não tem tela de carteira nem a permissão `wallet.view`. Ele vê o que recebeu no **total recebido do painel do leiloeiro** (`GET /lots/mine`, `totalReceivedCents`, só lotes arrematados) e o resultado por lote (BR-SETTLE-07). Um extrato separado para o leiloeiro está **fora do escopo**; se for desejado, basta conceder `wallet.view` ao papel `auctioneer` (uma linha em `RolePermission`, sem mudar código). Ver desvio D6 em `docs/engineering/architecture.md`.

### Lote (BR-LOT)
- BR-LOT-01 Todo lote nasce de um item da API externa; guarda **cópia completa** (título, imagem, atributos, origem) na criação.
- BR-LOT-02 Obrigatórios: item, lance inicial, incremento mínimo, início e fim. Extras opcionais (descrição).
- BR-LOT-03 Validações: lance inicial > 0; incremento > 0; fim posterior ao início; início não no passado ("agora" abre na hora); duração mínima 5 min.
- BR-LOT-04 Sem rascunho. Ao publicar: "Começar agora" ou "Agendar" (data e hora). Agendado abre sozinho. Horários no fuso do leiloeiro, exibidos com fuso explícito na revisão.
- BR-LOT-05 Estados Agendado/Ao vivo/Encerrado/Cancelado; mudança por tempo é automática.
- BR-LOT-06 Cancelados não aparecem na vitrine; pelo link direto mostram "lote cancelado".
- BR-LOT-07 Só o leiloeiro dono cancela, e só se o lote ainda não recebeu lances.
- BR-LOT-08 Lote com lances NÃO pode ser cancelado (sem estorno por cancelamento; opcional O2 descartado).
- BR-LOT-09 Sem edição após publicar; antes de publicar há tela de revisão com aviso disso.
- BR-LOT-10 O mesmo item (fonte + id na fonte) não pode estar em dois lotes Agendados/Ao vivo, nem de leiloeiros diferentes; verificação+criação indivisíveis (índice único parcial no banco); libera ao encerrar/cancelar. Na busca aparece "Em leilão".
- BR-LOT-11 Cancelamento e primeiro lance simultâneos: vale o que chegou primeiro; se o lance venceu, o cancelamento é recusado.

### Lance (BR-BID)
- BR-BID-01 Só em lote Ao vivo. Início inclusivo, fim vigente EXCLUSIVO: só vale lance recebido estritamente antes do fim; decisão sempre do servidor (relógio do servidor).
- BR-BID-02 Primeiro lance ≥ lance inicial.
- BR-BID-03 Seguintes ≥ lance atual + incremento mínimo.
- BR-BID-04 O líder não pode cobrir o próprio lance (nem para aumentar).
- BR-BID-05 Só quem tem a permissão bid.place (licitante). Visitante é levado ao login ao tentar dar o lance e volta ao lote com o valor preservado. Leiloeiro não tem a permissão.
- BR-BID-06 Todo lance é aceito ou recusado com UM motivo; recusa não entra no histórico nem mexe em saldo.
- BR-BID-07 Ordem de verificação (para no primeiro que falha): login e papel → estado do lote (cancelado, não iniciado, encerrado) → já está ganhando → abaixo do mínimo → saldo insuficiente. (valor inválido é validado antes de tudo.)
- BR-BID-08 Simultâneos: um por vez, na ordem de chegada; o segundo é reavaliado contra o novo lance atual (se ficar abaixo do mínimo, recusado informando o novo mínimo).
- BR-BID-09 Reenvio acidental (idempotencyKey) não gera dois lances.
- BR-BID-10 Cada lance aceito recebe seq (1,2,3…) e horário do servidor.
- BR-BID-11 Posição: ranking dos licitantes pelo maior lance de cada um; 1º = líder.

### Tempo e prorrogação (BR-TIME)
- BR-TIME-01 Lance aceito quando restam ≤ 2 min prorroga: novo fim = fim atual + 2 min (opção B). Fora da janela o fim não muda.
- BR-TIME-02 Soma das prorrogações de um lote ≤ 10 min (5 prorrogações). Passado o limite, lances na janela continuam aceitos mas o fim não muda.
- BR-TIME-03 Prorrogação fica registrada no histórico e a sala avisa.
- BR-TIME-04 Horários e contagem seguem o relógio do servidor.
- BR-TIME-05 Abertura e encerramento acontecem no horário, mesmo sem ninguém conectado.

### Liquidação e comprovante (BR-SETTLE)
- BR-SETTLE-01 Ao encerrar com líder: debita o vencedor (comprometido sai, total cai), credita o leiloeiro, gera comprovante.
- BR-SETTLE-02 Sem lances: fecha sem vencedor, sem movimentação.
- BR-SETTLE-03 Liquidação única e completa (débito, crédito, resultado e comprovante juntos ou nenhum), nunca duas vezes.
- BR-SETTLE-04 Não falha por saldo (já estava comprometido).
- BR-SETTLE-05 Sem comissão: leiloeiro recebe 100%.
- BR-SETTLE-06 Comprovante: código único e imprevisível, item (título/imagem), valor final, data/hora, leiloeiro, arrematante (pseudônimo), nº de lances, link para auditoria, impressão digital do histórico.
- BR-SETTLE-07 Leiloeiro vê por lote encerrado se foi arrematado e por quanto, e o total recebido.

### Auditoria (BR-AUD)
- BR-AUD-01 Histórico público, sem login, a qualquer momento (ao vivo ou encerrado).
- BR-AUD-02 Selo Íntegro/Adulterado recalculado a cada acesso (nunca selo guardado).
- BR-AUD-03 Alteração de valor/autor/horário, remoção ou inserção posterior é detectada, inclusive direto no banco.
- BR-AUD-04 Remoção dos ÚLTIMOS lances também é detectada: estado final do histórico amarrado ao lote (chainHead) e ao comprovante.
- BR-AUD-05 Quando adulterado, indica a partir de qual lance (seq) a sequência deixa de ser confiável.
- BR-AUD-06 Técnica livre, explicada no README com passo a passo para adulterar e ver a detecção.
- BR-AUD-07 Prorrogações e cancelamento fazem parte do histórico auditado.
- BR-AUD-08 Independe da API externa.

### Privacidade (BR-PRIV)
- BR-PRIV-01 Auditoria e comprovante nunca expõem nome, e-mail ou id interno.
- BR-PRIV-02 Pseudônimo ("Licitante 7F3A") estável dentro do lote e diferente entre lotes.
- BR-PRIV-03 Na sala, o logado vê os próprios lances como "Você".
- BR-PRIV-04 O leiloeiro aparece pelo nome de exibição.

### API externa (BR-EXT)
- BR-EXT-01 Itens só entram pela API pública escolhida (Scryfall).
- BR-EXT-02 Vitrine, salas, lances, carteira, auditoria e comprovante usam só a cópia guardada no lote; funcionam com a API fora.
- BR-EXT-03 Falha/limite da API afeta só a busca; o painel avisa e oferece itens já consultados (cache).
- BR-EXT-04 Imagem tem alternativa se o endereço externo falhar.
- BR-EXT-05 Buscas repetidas reaproveitam resultado recente; busca dispara após pausa de digitação.
- BR-EXT-06 Fonte e créditos exibidos no lote.

### Papéis e permissões (BR-RBAC)
- BR-RBAC-01 Toda ação é protegida por permissão, não por nome de papel. Ver packages/shared/src/permissions.ts.
- BR-RBAC-02 Papel = conjunto de permissões. Iniciais: Visitante, Licitante, Leiloeiro.
- BR-RBAC-03 Novas permissões e papéis podem ser criados depois, como dados (tabelas Role/Permission/RolePermission), sem mexer nas ações existentes.
- BR-RBAC-04 Cada papel indica se pode ser escolhido no cadastro público (publicSignup).
- BR-RBAC-05 A separação do enunciado vem das permissões (leiloeiro sem bid.place; licitante sem lot.create e lot.cancel).
- BR-RBAC-06 A interface esconde menus conforme permissões e o servidor sempre confere de novo.
- BR-RBAC-07 Recusa por permissão: FORBIDDEN (mensagem diz qual ação não é permitida).
- BR-RBAC-08 Papéis/permissões criados por dados iniciais ou script; sem tela administrativa por ora.

### Desempenho e isolamento (BR-PERF)
- BR-PERF-01 Visitantes só leem; sua carga nunca atrasa nem derruba lances de licitantes.
- BR-PERF-02 Falha/lentidão na leitura pública afeta só a visualização; lances, saldo, encerramento e liquidação seguem.
- BR-PERF-03 Logados na sala: tempo real por socket (meta ≤ 2 s). Visitantes: consulta periódica (RULES.VISITOR_POLL_MS = 5 s).
- BR-PERF-04 Cartões da vitrine atualizam por consulta periódica para todos.
- BR-PERF-05 Auditoria e comprovante públicos não competem com a operação de lances.
- BR-PERF-06 Arquitetura trata esse isolamento desde o início.

### Segurança anti-bot (BR-SEC)
- BR-SEC-01 Toda rota exige verificação Cloudflare Turnstile (páginas e operações, públicas e privadas).
- BR-SEC-02 Modo invisível: sem caixa nem desafio na tela.
- BR-SEC-03 Validação sempre no servidor (siteverify) antes de atender a rota.
- BR-SEC-04 Token é de uso único e vale 5 min: toda escrita leva token novo (cabeçalho `cf-turnstile-response`); o front renova depois de usar e antes de vencer.
- BR-SEC-05 Leituras (GET) e o handshake do socket usam um **passe de leitura** (cookie `ts_pass`, assinado, TTL 4 min) emitido por POST /api/turnstile/verify; renovado pelo front antes de vencer.
- BR-SEC-06 Token/passe ausente, vencido, reutilizado ou reprovado → TURNSTILE_FAILED; front mostra mensagem simples + "Tentar de novo".
- BR-SEC-07 Se o Cloudflare estiver indisponível, todas as rotas são recusadas (falha fechada) com aviso.
  - **Decisão registrada (BR-SEC-07, ADR-007):** a falha fechada vale para tudo o que **depende de uma consulta ao Cloudflare**: a verificação (`POST /turnstile/verify`) e toda escrita recebem `TURNSTILE_FAILED` (`VERIFICATION_UNAVAILABLE`) com aviso. Leituras e socket de quem **já tem um passe de leitura válido** (`ts_pass`) não consultam o Cloudflare e continuam funcionando com ele fora do ar, **no máximo pelo TTL do passe (4 min)**; depois disso são recusadas. Aceito de propósito para proteger a disponibilidade da leitura pública; o passe é assinado, de curta duração e não pode ser renovado sem o Cloudflare. Ver desvio D5 em `docs/engineering/architecture.md`.
- BR-SEC-08 Chaves em variáveis de ambiente; secreta nunca vai ao front; em dev/E2E usar as chaves de teste do Cloudflare.
- BR-SEC-09 Mensagens de erro genéricas.
  Chaves de teste: site key invisível que passa `1x00000000000000000000BB`, que falha `2x00000000000000000000BB`; secret que valida `1x0000000000000000000000000000000AA`, que reprova `2x0000000000000000000000000000000AA`, duplicado `3x0000000000000000000000000000000AA`.

### Qualidade e testes (BR-QA)
- BR-QA-01 Cada BR e cada critério de aceite tem ≥ 1 teste automatizado.
- BR-QA-02 Unitários do front: Vitest.
- BR-QA-03 Unitários do back: Jest com SWC (@swc/jest); back em TypeScript/Node.
- BR-QA-04 E2E: Playwright, todos os casos de uso (seção 5), sucesso e cada recusa.
- BR-QA-05 E2E roda contra a app real (front, back, banco, seed); só API externa e relógio podem ser controlados.
- BR-QA-06 Testes de tempo não esperam tempo real: relógio controlável (ClockService + /api/test/clock) sem alterar produção.
- BR-QA-07 API externa substituível por respostas controladas (normal, fora do ar, limite, sem imagem, item some).
- BR-QA-08 Cada E2E parte de estado conhecido e é independente (cria os próprios usuários e lotes) → pode rodar em paralelo.
- BR-QA-09 Tempo real/concorrência/reconexão usam vários usuários simultâneos (contextos de navegador separados).
- BR-QA-10 Adulteração testada alterando o banco diretamente.
- BR-QA-11 Um comando roda unitários front, back e E2E; falha de E2E gera relatório com screenshot e trace.
- BR-QA-12 No E2E o Turnstile usa as chaves de teste do Cloudflare (passa, falha, duplicado).

## 3. Features (F00–F13) — resumo e aceite
- **F00 Contrato:** packages/shared + docs/engineering/api-contract.md (feito na base).
- **F01 Contas e acesso (+RBAC):** cadastro, login/logout, sessão, papéis/permissões como dados; AuthGuard global; GET /auth/me traz permissões. Aceite: visitante não acessa carteira/painel; licitante não acessa painel; leiloeiro não dá lance; recarregar mantém login.
- **F02 Carteira:** saldos total/comprometido/disponível, depósito simulado, extrato; operações atômicas para outras features. Aceite: deposita 500 → 500/0/500; lidera com 200 → 500/200/300; superado → 500/0/500; arremata 200 → total 300.
- **F03 Catálogo externo:** busca Scryfall normalizada (CatalogItem), cache de consultados, estados (carregando, vazio, fora do ar, limite), "Em leilão". Aceite: com a API fora, busca avisa e oferece itens já consultados; resto do sistema normal.
- **F04 Lotes + painel do leiloeiro:** criar (agora/agendado), revisão, cancelar (sem lances), listar meus lotes com resultado e total recebido. Aceite: validações por campo; agendado abre sozinho; cancelar com lances recusado; cancelado sai da vitrine.
- **F05 Vitrine:** abas Ao vivo/Agendados/Encerrados, ordens (ao vivo: fim mais próximo; agendados: início mais próximo; encerrados: mais recentes), paginação, cancelados ocultos, atualização periódica; opcional O1 busca/filtro.
- **F06 Motor de lances:** regras BR-BID, BR-TIME e BR-WALLET numa operação indivisível (trava do lote), eventos, prorrogação, auditoria. Aceite (inicial 100, incremento 10): A 90→recusado; A 100→ok; A 150→já ganhando; B 105→abaixo (mín 110); B 110→ok, A liberado; A (100 disp.) 120→saldo insuficiente; lance com 1:30 → fim +2 min; com 5:00 → fim igual; B e C 120 juntos → só o primeiro, o outro recusado com novo mínimo.
- **F07 Sala ao vivo:** lance atual, mínimo, cronômetro (relógio do servidor), faixa de status, campo de lance, histórico com "Você", posição, tempo real para logados / periódico para visitantes, reconexão, auditoria. 
- **F08 Encerramento e liquidação:** job que fecha no fim vigente (inclusive após reinício), liquida, gera comprovante, emite eventos. Idempotente.
- **F09 Meus arremates e comprovante público.**
- **F10 Auditoria:** cadeia de hashes (HMAC) por lote cobrindo lances, prorrogações, cancelamento e fechamento; verificação recalculada a cada acesso; detecta alteração/remoção (inclusive do último)/inserção/reordenação; página pública.
- **F11 Entrega:** seed (1 leiloeiro, 2 licitantes com saldo; lotes: ao vivo com lances abertos e fim distante, agendado, encerrado com arremate e comprovante, encerrado sem lances; horários relativos ao momento do seed; comando de reset), deploy público, README (config, usuários de teste, API e limites, técnica de auditoria e como adulterar, decisões ambíguas, limitações, como rodar testes, chaves Turnstile, roteiro de avaliação), declaração de uso de IA.
- **F12 Testes:** Vitest (front), Jest+SWC (back), Playwright (E2E), base compartilhada de helpers.
- **F13 Turnstile invisível:** ver BR-SEC.
- Opcionais: O1 busca/filtro (F05), O3 Docker Compose, O5 dark mode. (O2 descartado; O4 virou F12.)

## 4. Motivos de recusa (código estável; mensagens em packages/shared/src/errors.ts)
BID_LOT_NOT_STARTED{startsAt} · BID_LOT_ENDED · BID_ALREADY_LEADING{currentBidCents} · BID_BELOW_MINIMUM{minNextBidCents,currentBidCents} ·
BID_INSUFFICIENT_BALANCE{availableCents,missingCents} · BID_LOT_CANCELLED · BID_AUCTIONEER_NOT_ALLOWED · BID_INVALID_AMOUNT · AUTH_REQUIRED ·
FORBIDDEN · LOT_NOT_FOUND · EMAIL_ALREADY_REGISTERED · INVALID_CREDENTIALS · VALIDATION_FAILED{fields[]} · DEPOSIT_INVALID_AMOUNT · LOT_ITEM_ALREADY_AUCTIONED ·
LOT_CANCEL_HAS_BIDS{bidCount} · LOT_CANCEL_ENDED · LOT_NOT_OWNED · SEARCH_UNAVAILABLE{recent[]} · SEARCH_RATE_LIMITED{retryAfterSec} · ITEM_UNAVAILABLE ·
RECEIPT_NOT_FOUND · TURNSTILE_FAILED · INTERNAL_ERROR.

## 5. Casos de uso e cobertura E2E (todos precisam de sucesso + cada recusa)
UC01 Cadastro (dois papéis; e-mail duplicado; senha curta; vazios) · UC02 Login/logout/sessão · UC03 Acesso por papel · UC04 Depositar (válido; zero; negativo; >2 casas) ·
UC05 Carteira e extrato (saldos após depositar, liderar, ser superado, arrematar) · UC06 Buscar itens (resultados; vazio; API fora; limite; sem imagem; sem título) ·
UC07 Criar lote (agendado; agora; fim<início; zeros; início passado; duração<5 min; item já em lote ativo; item some; revisão com aviso; início que passa durante o preenchimento) ·
UC08 Cancelar lote (sem lances; com lances recusado; de outro leiloeiro; encerrado; sai da vitrine; cancelamento×primeiro lance) · UC09 Meus lotes/resultados/total recebido ·
UC10 Vitrine (abas e ordens; cancelado oculto; muda de aba sozinho; atualiza valores; vazios; paginação) · UC11 Sala como visitante (leitura; login ao dar lance e volta ao lote) ·
UC12 Dar lance (todos os motivos; duplo clique; simultâneos) · UC13 Liderar e ser superado (indicadores, colocação, comprometido/liberado, dois lotes sem estourar saldo) ·
UC14 Prorrogação (janela; fora da janela; várias até 10 min; depois do limite fim fixo; aviso; lance no instante do fim recusado) ·
UC15 Encerramento e liquidação (vencedor; sem lances; prorrogado; sem ninguém conectado; sem liquidar duas vezes) · UC16 Meus arremates · UC17 Comprovante (copiar link; janela anônima; sem dados pessoais; código inexistente; API fora) ·
UC18 Auditoria (íntegro; adulterado por valor, autor, horário, lance do meio removido, último removido, lance inserido, ordem trocada; ponto da quebra; sem login; lote ao vivo) ·
UC19 Privacidade (pseudônimo estável no lote e diferente entre lotes; "Você"; sem nome/e-mail) · UC20 Resiliência à API externa · UC21 Tempo real e reconexão (dois usuários; queda → reconectando, lance desativado, ressincroniza) ·
UC22 Primeiro acesso do avaliador (usuários do README) · UC23 Tentar cancelar lote com lances · UC24 Busca/filtro (O1, se feito) · UC25 Tema claro/escuro (O5, se feito) ·
UC26 Visitantes não afetam licitantes · UC27 Turnstile (passa; falha → TURNSTILE_FAILED e tela de falha; token reutilizado; rotas públicas também; renovação; sala aberta >5 min; Cloudflare indisponível).

## 6. Design
design/index.html (guia anotado de 25 telas), design/screens/*.html (protótipos), design/styles.css (design system). Textos de feedback = catálogo de motivos.
