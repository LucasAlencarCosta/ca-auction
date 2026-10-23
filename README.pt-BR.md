# Casa Áurea Leilões

> English: [README.md](README.md)

Casa de leilões online de itens colecionáveis (cartas de Magic: The Gathering, pela API pública do [Scryfall](https://scryfall.com/docs/api)). **Leiloeiros** publicam lotes montados com cartas reais, **licitantes** depositam saldo simulado, dão lances ao vivo e recebem um **comprovante** compartilhável, e **qualquer pessoa, sem login,** pode abrir a **página de auditoria** de um lote e ver se o histórico de lances foi adulterado.

- **Demo no ar:** `https://TODO-your-deploy-url` (placeholder: preenchido depois do deploy, veja [docs/engineering/deploy.md](docs/engineering/deploy.md), em inglês)
- **Usuários de teste:** veja [Usuários de teste](#usuários-de-teste-e-dados-do-seed) (senha `Demo@12345`)
- **Documentação de produto** (português, pronta para o Notion): [docs/product](docs/product) · **Documentação de engenharia** (inglês): [docs/engineering](docs/engineering) · **Regras para quem contribui e para agentes de IA:** [CLAUDE.md](CLAUDE.md)

## Capturas de tela

<!-- Placeholders: coloque as imagens em docs/delivery/screenshots/ mantendo estes nomes. Os vídeos de demonstração ficam em docs/delivery/videos/. -->

| Vitrine | Sala ao vivo | Auditoria (íntegra) |
|---|---|---|
| ![Vitrine](docs/delivery/screenshots/showcase.png) | ![Sala](docs/delivery/screenshots/room.png) | ![Auditoria](docs/delivery/screenshots/audit-intact.png) |

| Auditoria (adulterada) | Comprovante | Carteira |
|---|---|---|
| ![Adulterada](docs/delivery/screenshots/audit-tampered.png) | ![Comprovante](docs/delivery/screenshots/receipt.png) | ![Carteira](docs/delivery/screenshots/wallet.png) |

## Funcionalidades

- **Contas e papéis:** cadastro com papel público (licitante ou leiloeiro), login com cookie de sessão de 7 dias, papéis e permissões guardados como dados (RBAC), sem recuperação de senha por decisão de escopo.
- **Carteira:** depósitos simulados, saldo total / comprometido / disponível, extrato com todo movimento; valores em centavos inteiros (BRL).
- **Catálogo:** busca no Scryfall, escolha da carta; o lote guarda uma cópia completa do item, então o leilão continua funcionando se o Scryfall cair.
- **Lotes:** começar agora ou agendar, tela de revisão, cancelamento só enquanto não há lances, um lote ativo por item.
- **Vitrine:** abas Ao vivo / Agendados / Encerrados, paginada (12 por página), atualizada periodicamente.
- **Sala ao vivo:** cronômetro conduzido pelo servidor, lance atual e próximo mínimo, situação ("Liderando", "Superado"), histórico com "Você", atualização em tempo real por Socket.IO para quem está logado, consulta a cada 5 s para visitantes, reconexão com ressincronização.
- **Motor de lances:** uma decisão por vez em cada lote (trava de linha), toda recusa tem exatamente um código estável, reenvio idempotente, prorrogação anti-sniping.
- **Encerramento e liquidação:** os lotes fecham no horário mesmo sem ninguém conectado; o vencedor é debitado, o leiloeiro recebe 100% (sem comissão) e um **comprovante público** com código imprevisível é emitido, tudo em uma única transação.
- **Auditoria:** cadeia de hashes HMAC por lote, à prova de adulteração, recalculada a cada acesso, pública e pseudonimizada (nunca nomes, e-mails ou ids).
- **Proteção anti-bot:** Cloudflare Turnstile em modo invisível em todas as rotas.
- **Interface bilíngue** (inglês e português do Brasil) e tema claro/escuro.
- **Entrega:** seed com cenário pronto, imagem Docker de um só contêiner, Docker Compose, guia de deploy.

## Stack

| Área | Tecnologia |
|---|---|
| API | NestJS 10, TypeScript, Prisma 5, PostgreSQL 16, Socket.IO, zod |
| Web | React 18, Vite, TypeScript, TanStack Query, React Router, i18next |
| Contrato | `packages/shared`: tipos de DTO, schemas zod, rotas, eventos, catálogo de erros, constantes de negócio (build com tsup) |
| Testes | Jest + `@swc/jest` (API), Vitest + Testing Library (web), Playwright (E2E, com vídeos de demonstração) |
| Entrega | Docker (multi-stage), Docker Compose, Cloudflare Turnstile |

## Resumo da arquitetura

Monolito modular organizado por domínio (contexto delimitado), espelhado no back-end e no front-end. Regras completas no [CLAUDE.md](CLAUDE.md), assinaturas dos serviços públicos em [docs/engineering/architecture.md](docs/engineering/architecture.md), rotas em [docs/engineering/api-contract.md](docs/engineering/api-contract.md), referência por domínio em [docs/engineering/domains.md](docs/engineering/domains.md).

| Domínio | Responsabilidade |
|---|---|
| `auth` | cadastro, login, sessão, RBAC como dados, guarda global |
| `payments` | carteira, depósito simulado, extrato, comprometer / liberar / liquidar de forma atômica |
| `catalog` | cliente do Scryfall, normalização, cache dos itens consultados, simulação em modo de teste |
| `audit` | cadeia de hashes HMAC por lote, verificação, visão pública da auditoria |
| `auctions` | lotes, vitrine, motor de lances, liquidação, comprovantes, meus lances |
| `security` | guarda do Cloudflare Turnstile, endpoint de verificação, passe de leitura |
| `realtime` | gateway Socket.IO e fachada `RealtimeService` |
| `testing` | `/api/test/*` (só com `TEST_MODE=1`): reset, relógio, simulação do catálogo, run-closer |

```
apps/api/src/  main.ts  config.ts  shared/ (kernel)  domains/<domínio>/{domain,application,infrastructure,presentation,__tests__}  seed/
apps/web/src/  app/  shared/{ui,layout,lib,i18n,styles}  domains/<domínio>/{api,components,pages,i18n}
packages/shared/  e2e/  docs/  design/
```

Decisões principais: dinheiro em centavos inteiros; todo horário de negócio vem do `ClockService` (nunca `new Date()`), o que torna determinísticos os testes que dependem de tempo; o lance trava primeiro a linha do lote e depois as carteiras em ordem crescente de id (sem deadlock); os domínios conversam por serviços exportados, então qualquer um pode virar serviço próprio; toda regra de negócio tem um id `BR-*` citado no código e nos testes ([docs/product/requirements.md](docs/product/requirements.md)).

## Início rápido (desenvolvimento local)

Requisitos: Node.js 22, npm 10+, PostgreSQL 16 (local, ou `docker run -d --name leiloes-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=leiloes -p 5432:5432 postgres:16`).

```bash
npm install
cp .env.example apps/api/.env          # ajuste DATABASE_URL se usuário/senha do PostgreSQL forem outros
npm run build:shared                   # a API importa o contrato compilado
npm run db:migrate                     # prisma migrate deploy
npm run db:seed                        # usuários e lotes de demonstração (pode rodar duas vezes)
npm run dev:api                        # API em http://localhost:3001
npm run dev:web                        # web em http://localhost:5173 (proxy para /api e /socket.io)
```

Abra <http://localhost:5173>. Sem nenhuma configuração a web usa as chaves de teste do Turnstile que sempre passam (veja [Turnstile](#cloudflare-turnstile-invisível)). O `npm run db:seed` imprime os usuários de teste, o código do comprovante e os ids dos lotes.

Para recomeçar com um cenário novo: ponha `TEST_MODE=1` em `apps/api/.env`, reinicie a API e rode `curl -X POST http://localhost:3001/api/test/reset` (apaga todas as tabelas e roda o seed de novo), ou recrie o banco.

Se você gerar o build da web (`npm run build -w @leiloes/web`), a API também serve `apps/web/dist` (veja `WEB_DIST`), então <http://localhost:3001> mostra o build de produção.

## Docker Compose

```bash
printf 'JWT_SECRET=%s\nAUDIT_SECRET=%s\nPSEUDONYM_SECRET=%s\n' $(openssl rand -hex 32) $(openssl rand -hex 32) $(openssl rand -hex 32) > .env
docker compose up --build              # PostgreSQL 16 + a aplicação
```

Abra <http://localhost:3000>. O contêiner aplica as migrações, carrega o cenário de demonstração em banco vazio (`SEED_ON_BOOT=1`) e serve API + web + sockets em um único processo. A imagem roda com `NODE_ENV=production`, o que faz a API recusar a partida com `TEST_MODE=1`, `TURNSTILE_ENFORCE=0` ou segredos ausentes/iguais ao padrão de desenvolvimento; por isso o `docker-compose.yml` **não tem valor padrão para `JWT_SECRET`, `AUDIT_SECRET` e `PSEUDONYM_SECRET`**: crie antes um `.env` (`printf 'JWT_SECRET=%s\nAUDIT_SECRET=%s\nPSEUDONYM_SECRET=%s\n' $(openssl rand -hex 32) $(openssl rand -hex 32) $(openssl rand -hex 32) > .env`), senão o compose para com uma mensagem clara. Copie do `.env.example` para ajustar as demais configurações. A imagem e o passo a passo de deploy (Render, Fly.io, Railway, VPS), os passos no painel da Cloudflare e o procedimento de rollback estão em [docs/engineering/deploy.md](docs/engineering/deploy.md) (inglês).

## Configuração

Todas as variáveis estão documentadas no [.env.example](.env.example).

| Variável | Para que serve |
|---|---|
| `DATABASE_URL`, `PORT` | conexão com o PostgreSQL e porta de escuta |
| `JWT_SECRET` | assina o cookie de sessão e o passe de leitura do Turnstile |
| `AUDIT_SECRET` | chave HMAC da cadeia de auditoria; **não fica no banco**; não troque (veja abaixo) |
| `PSEUDONYM_SECRET` | chave dos pseudônimos de licitante por lote |
| `TURNSTILE_SECRET_KEY` | chave secreta do Turnstile (servidor) |
| `VITE_TURNSTILE_SITE_KEY` | chave pública do Turnstile, variável de **build** do bundle web (refaça o build ao trocar) |
| `COOKIE_SECURE` | `1` atrás de HTTPS |
| `TEST_MODE` | `1` habilita `/api/test/*`; nunca em ambiente público |
| `SETTLEMENT_TICKER` | `1` (padrão) roda a tarefa de abrir/fechar lotes a cada segundo e na inicialização |
| `WEB_DIST` | pasta do build da web a servir (padrão `apps/web/dist`) |
| `SEED_ON_BOOT` | `1` carrega o cenário de demonstração quando o banco não tem os usuários de teste |

## Usuários de teste e dados do seed

Senha dos três: **`Demo@12345`**.

| Papel | E-mail | Nome de exibição | Observações |
|---|---|---|---|
| Leiloeiro | `auctioneer@demo.test` | Vintage Gallery | dono de todos os lotes do seed; recebeu R$ 1.750,00 do lote arrematado |
| Licitante | `bidder1@demo.test` | Marina Costa | R$ 20.000,00 de saldo total; lidera "Lightning Bolt" (R$ 150,00 comprometidos); arrematou "Sol Ring" |
| Licitante | `bidder2@demo.test` | Rafael Lima | R$ 20.000,00 de saldo total; lidera "Black Lotus" (R$ 8.000,00 comprometidos) |

O seed (`apps/api/src/seed/scenario.ts`, dados em `seed/cards.json`, cartas reais do Scryfall) grava direto no banco via Prisma e o `AuditService` real, então as cadeias de auditoria, as carteiras e o comprovante ficam consistentes e **ÍNTEGROS**. Todos os horários são relativos ao momento do seed.

| Lote (carta) | Estado | O que demonstra |
|---|---|---|
| Black Lotus | Ao vivo, termina em ~3 h | 8 lances alternados entre os dois licitantes, bidder2 lidera com R$ 8.000,00 (próximo mínimo R$ 8.250,00); longo o bastante para uma avaliação ao vivo |
| Lightning Bolt | Ao vivo, termina em ~20 min | 4 lances, bidder1 lidera com R$ 150,00; perto o bastante para ver o fim de um leilão |
| Mais 11 cartas (Ancestral Recall, Time Walk, Mox Sapphire, Mox Jet, Counterspell, Serra Angel, Shivan Dragon, Wrath of God, Jace, Tarmogoyf, Llanowar Elves) | Ao vivo, sem lances, terminando entre 45 min e 3 dias | 13 lotes ao vivo no total, então a vitrine pagina |
| Snapcaster Mage | Agendado, abre em 1 h | abre sozinho |
| Birds of Paradise | Agendado, abre amanhã | |
| Sol Ring | Encerrado, **arrematado** por bidder1 por R$ 1.750,00 | 6 lances, 3 prorrogações anti-sniping, entrada CLOSED, comprovante, débito e crédito na carteira |
| Swords to Plowshares | Encerrado, sem vencedor | fechou sem lances, sem movimentação de dinheiro |
| Demonic Tutor | Cancelado | fora da vitrine; o link direto mostra "lote cancelado" |

**Comprovante do lote arrematado:** o seed imprime o código (códigos de comprovante são strings aleatórias de 12 caracteres, então mudam a cada seed). No app: entre como `bidder1@demo.test` e abra **Meus lances** (histórico), onde está o link do comprovante. O link tem a forma `/receipts/<código>` e é público.

Os lotes do seed continuam vivos em tempo real: o que "termina em ~20 min" fecha e liquida sozinho, e o de 3 h também. Rode o seed de novo pouco antes de uma avaliação (veja [Início rápido](#início-rápido-desenvolvimento-local)).

## Como avaliar: roteiro guiado de 10 minutos

1. **Vitrine (visitante, 1 min).** Abra `/auctions`. Aba Ao vivo: 13 lotes em duas páginas, do fim mais próximo ao mais distante; Agendados: 2; Encerrados: 2; o lote cancelado não aparece. Abra **Black Lotus**: dá para ler tudo, mas como visitante a sala consulta a cada 5 s em vez de usar o socket. Tente dar um lance: você é levado ao login e volta ao lote com o valor preservado.
2. **Cadastro (1 min).** Crie sua própria conta de licitante (o formulário permite escolher licitante ou leiloeiro). Troque o idioma (English / Português) e o tema no cabeçalho. Ou entre como `bidder1@demo.test`.
3. **Depósito (1 min).** Em **Carteira**, deposite R$ 500,00: total 500 / comprometido 0 / disponível 500 e uma entrada no extrato aparecem na hora. (Os licitantes do seed já têm R$ 20.000,00.)
4. **Lance (1 min).** Em **Black Lotus**, dê o próximo mínimo (R$ 8.250,00 para um usuário do seed). A sala mostra você liderando, o valor fica comprometido na carteira e o histórico lista seu lance como "Você". Tentativas inválidas mostram um motivo claro: abaixo do mínimo, cobrir o próprio lance, saldo insuficiente.
5. **Ser superado em tempo real (2 min).** Abra uma segunda janela (anônima) logada como `bidder2@demo.test` e dê outro lance no Black Lotus. Na primeira janela você recebe o aviso de superado, sua situação muda e o valor comprometido volta ao disponível, sem recarregar.
6. **Anti-sniping (2 min).** Um lance aceito quando restam 2 minutos ou menos soma 2 minutos ao fim vigente (até 10 minutos no total por lote); a sala avisa a prorrogação. O Lightning Bolt termina em cerca de 20 minutos: dê um lance nos últimos 2 minutos. Se não quiser esperar: entre como leiloeiro, publique qualquer carta com a menor duração (5 minutos, "começar agora") e dê o lance depois de 3 minutos; ou, em execução local com `TEST_MODE=1`, mova o relógio: `curl -X POST localhost:3001/api/test/clock -H 'content-type: application/json' -d '{"advanceMs": 1080000}'` (18 minutos) e dê o lance.
7. **Encerramento e comprovante (1 min).** Quando o lote termina ele fecha sozinho: vencedor debitado, leiloeiro creditado, comprovante criado. Abra o comprovante do seed (veja acima) em janela anônima: item, valor final, leiloeiro, **pseudônimo** do arrematante (ex.: "Licitante 7F3A"), número de lances e a impressão digital do histórico; sem nome nem e-mail.
8. **Auditoria (1 min).** Do comprovante ou da página do lote, abra a auditoria do **Sol Ring** (`/lots/<id>/audit`, sem login): o selo diz **Íntegro** e a lista mostra cada lance, as três prorrogações e o fechamento, com pseudônimos.
9. **Adulterar e detectar (1 min).** Siga o [passo a passo de adulteração](#passo-a-passo-para-adulterar) e recarregue a página de auditoria: o selo vira **Adulterado** e indica a partir de qual entrada o histórico deixa de ser confiável.
10. **Visão do leiloeiro (opcional).** Entre como `auctioneer@demo.test`: o **Painel do leiloeiro** mostra cada lote com o resultado e o total recebido (R$ 1.750,00); **Novo lote** busca no Scryfall (precisa de internet), depois tela de revisão e publicação.

## Auditoria à prova de adulteração

**Técnica: cadeia de hashes HMAC-SHA256 por lote, verificada de novo a cada requisição.**

- Cada fato de um lote é uma linha de `audit_entries`: `BID`, `EXTENSION` (anti-sniping), `CANCELLED`, `CLOSED`. Cada linha tem `seq` (1, 2, 3...), uma cópia imutável do fato (`payload`: id do lance, id do licitante, valor, horário...), `prevHash` e `hash`.
- `hash = HMAC-SHA256(AUDIT_SECRET, jsonCanônico({ lotId, seq, type, payload, prevHash, createdAt }))`. O JSON canônico tem as chaves ordenadas em todos os níveis e nenhum espaço, então não depende da ordem das chaves do `jsonb` no PostgreSQL. A primeira entrada tem `prevHash = "GENESIS"`.
- O segredo fica no ambiente, **não no banco**. Quem só consegue editar o banco altera dados mas não consegue calcular um hash válido para os dados alterados.
- **A ponta da cadeia é ancorada em mais três lugares**, para que a remoção das *últimas* entradas não passe despercebida: `lots.chainHead` (hash da última entrada), `receipts.chainHead` (hash da entrada `CLOSED`, ou seja, a impressão digital de todo o histórico na liquidação; o vencedor pode guardá-la) e `lots.bidCount` (número de entradas de lance).
- **A verificação recalcula tudo a cada chamada** (nada é guardado em cache; não existe "selo" armazenado): lê o lote, suas entradas e suas linhas da tabela `bids` em um único instantâneo consistente, recalcula todos os hashes e elos, compara a ponta com `lots.chainHead` e `receipts.chainHead`, compara o número de entradas `BID` com `lots.bidCount` e confere cada entrada `BID` com a tabela `bids` (licitante, valor, horário, ordem, lances faltando ou sobrando).
- Detecta: entrada ou lance alterado (valor, autor ou horário), entrada removida do meio (buraco na sequência), entrada inserida, entradas reordenadas, remoção das *últimas* entradas e tabela `bids` divergente da cadeia, inclusive com edição feita direto no banco. O resultado é `INTACT` ou `TAMPERED` mais `firstBrokenSeq`: a primeira entrada a partir da qual a sequência deixa de ser confiável.
- A visão pública (`GET /api/lots/:id/audit`) mostra só pseudônimos. O pseudônimo é `HMAC(PSEUDONYM_SECRET, lotId:userId)` cortado em 4 dígitos hexadecimais: estável dentro de um lote, diferente entre lotes, nunca reversível para nome, e-mail ou id.
- Independe da API externa: usa só dados guardados no lote.

Implementação: `apps/api/src/domains/audit` (lógica pura da cadeia em `domain/chain.ts`). Detalhes: [docs/engineering](docs/engineering).

### Passo a passo para adulterar

Com o banco do seed (Docker Compose: `docker compose exec db psql -U leiloes leiloes`; local: `psql "$DATABASE_URL"`). Os nomes das tabelas são os do Prisma; as colunas são camelCase e precisam de aspas.

```sql
-- 0) ache os lotes
SELECT id, title, "bidCount", "chainHead" FROM lots WHERE title IN ('Black Lotus', 'Lightning Bolt', 'Sol Ring');
```

Abra `/lots/<id>/audit` antes e depois de cada passo (recarregue: o veredito é recalculado). Execute um passo por vez, ou restaure o banco entre os passos (rode o seed de novo).

```sql
-- 1) Alterar o valor de um lance (a tabela bids diverge da cadeia). Esperado: TAMPERED a partir do seq 3.
UPDATE bids SET "amountCents" = "amountCents" + 100
 WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Black Lotus') AND seq = 3;

-- 2) Reescrever a própria entrada de auditoria (o hash guardado deixa de bater). Esperado: TAMPERED a partir do seq 2.
UPDATE audit_entries SET payload = jsonb_set(payload, '{amountCents}', '1')
 WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Lightning Bolt') AND seq = 2;

-- 3) Remover a ÚLTIMA entrada para esconder como o leilão terminou. Esperado: TAMPERED, porque a ponta recalculada
--    deixa de ser igual a lots.chainHead / receipts.chainHead (informa o primeiro seq que falta).
DELETE FROM audit_entries
 WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Sol Ring')
   AND seq = (SELECT max(seq) FROM audit_entries WHERE "lotId" = (SELECT id FROM lots WHERE title = 'Sol Ring'));
```

Outras coisas para tentar: apagar um lance de `bids` (e a entrada de auditoria correspondente, "apagando os rastros": o `prevHash` da entrada seguinte e a ponta continuam quebrando), mudar `"createdAt"` ou `"bidderId"` de um lance, inserir uma linha em `audit_entries`, trocar dois valores de `seq`. Quem adultera também precisaria conhecer o `AUDIT_SECRET`; o projeto não protege contra quem tem o banco e esse segredo ao mesmo tempo (veja [Limitações conhecidas](#limitações-conhecidas-e-comportamentos-inesperados)). Os mesmos três passos estão automatizados em `apps/api/src/seed/__tests__/seed.spec.ts`, e a suíte E2E adultera o banco de todas essas formas (BR-QA-10).

## Tempo e regras de prorrogação

- Um lote é **Agendado** antes de `startsAt`, **Ao vivo** de `startsAt` até o fim vigente e depois **Encerrado**. O fim é **exclusivo**: um lance recebido exatamente no fim é recusado. O relógio do servidor decide tudo.
- **Anti-sniping:** um lance aceito quando restam **2 minutos ou menos** move o fim para *fim vigente + 2 minutos*. Fora dessa janela o fim não muda. A prorrogação total de um lote é limitada a **10 minutos** (5 prorrogações); depois do limite, lances na janela continuam aceitos mas o fim fica fixo. Cada prorrogação é uma entrada `EXTENSION` da cadeia de auditoria e um evento na sala.
- Duração mínima de um lote: 5 minutos. Abertura e encerramento acontecem no horário mesmo sem ninguém conectado (uma tarefa roda a cada segundo e uma vez na inicialização para recuperar o atraso após uma parada).
- As constantes ficam em `packages/shared/src/rules.ts`.

## API externa: Scryfall

- Os itens vêm só da API pública do Scryfall (`/cards/search`, `/cards/:id`). As requisições enviam `User-Agent: CasaAureaLeiloes/1.0` e `Accept: application/json`, como o Scryfall exige, são serializadas com pelo menos **100 ms** entre chamadas (o Scryfall pede 50-100 ms) e expiram em 5 s.
- Limites e falhas: HTTP 429 vira `SEARCH_RATE_LIMITED` (com `retryAfterSec`); erro de rede, timeout ou 5xx vira `SEARCH_UNAVAILABLE` e o painel oferece os 12 itens consultados mais recentemente, do cache no banco; item que sumiu vira `ITEM_UNAVAILABLE`. Resultados de busca ficam em cache em memória por 60 s e itens consultados no banco por 24 h.
- Um lote guarda uma **cópia completa** do item (título, coleção, URL da imagem, atributos, link da fonte) quando é criado. Vitrine, sala, lances, carteira, auditoria e comprovante nunca chamam o Scryfall, então continuam funcionando se ele cair. As imagens das cartas vêm do servidor de imagens do Scryfall, com alternativa quando o endereço falha. Fonte e créditos aparecem em cada lote.
- O mesmo item não pode estar em dois lotes ativos (índice único parcial no banco).
- Os testes podem simular a API (`normal`, `down`, `rate_limited`, `no_image`, `no_title`) por `POST /api/test/catalog` quando `TEST_MODE=1`.

## Cloudflare Turnstile (invisível)

- **Toda** rota exige Turnstile, inclusive as públicas, em modo **invisível** (nenhum widget na tela).
- **Escritas** (POST/PUT/PATCH/DELETE) levam o cabeçalho `cf-turnstile-response` com um **token novo e de uso único** (vale 5 min na Cloudflare); o servidor o valida no `siteverify` antes de atender a rota.
- **Leituras** (GET) e o handshake do Socket.IO usam um **passe de leitura**: cookie `ts_pass` assinado, httpOnly, válido por 4 minutos, emitido por `POST /api/turnstile/verify` depois de validar um token. A web o renova antes de vencer.
- Token ausente, vencido, reutilizado ou reprovado -> `403 TURNSTILE_FAILED`; se a Cloudflare estiver inacessível tudo é recusado (falha fechada). Isentos: `GET /api/health`, `POST /api/turnstile/verify` e `/api/test/*` (só com `TEST_MODE=1`).
- A chave **secreta** é variável de ambiente de execução e nunca chega ao navegador; a chave de **site** é pública e entra no bundle da web durante o build (`VITE_TURNSTILE_SITE_KEY`).
- **Desenvolvimento e testes** usam as chaves de teste da Cloudflare (os valores padrão): site `1x00000000000000000000BB` (sempre passa, invisível) ou `2x00000000000000000000BB` (sempre falha); secreta `1x0000000000000000000000000000000AA` (sempre valida), `2x0000000000000000000000000000000AA` (sempre reprova), `3x0000000000000000000000000000000AA` ("token já usado").
- Produção: crie um widget Invisível no painel da Cloudflare e adicione seu domínio; passo a passo em [docs/engineering/deploy.md](docs/engineering/deploy.md) (inglês).
- Consequência para ferramentas: `curl`/Postman precisam de um token (escritas) ou do cookie `ts_pass` (leituras), como o navegador.

## Internacionalização

A interface é bilíngue: **inglês** (`en`, idioma de reserva) e **português do Brasil** (`pt-BR`) com i18next. Todo texto visível é uma chave em `apps/web/src/**/i18n/{en,pt-BR}.json` ou `shared/i18n/locales/*/common.json`; um teste de paridade falha se uma chave existir em só um idioma. O seletor de idioma guarda a escolha em `localStorage('locale')`; na primeira visita vale o idioma do navegador. **A API só fala inglês**: devolve códigos estáveis (`BID_BELOW_MINIMUM`, ...) e a web os traduz com os dados do erro. Datas e valores usam `Intl` no idioma ativo. Tudo no código (identificadores, comentários, testes) é em inglês; a documentação de produto em `docs/product` é em português.

## RBAC: papéis e permissões como dados

Toda ação é protegida por uma **permissão** (`bid.place`, `wallet.deposit`, `lot.create`...), nunca pelo nome do papel. Papéis, permissões e seus vínculos são linhas do banco (`Role`, `Permission`, `RolePermission`); `Role.publicSignup` define se um papel aparece no formulário de cadastro. O leiloeiro não tem `bid.place`; o licitante não tem `lot.create` nem `lot.cancel`. A web esconde menus por permissão e o servidor sempre confere de novo (`403 FORBIDDEN` com a permissão que falta).

Adicionar uma permissão: declare a chave em `packages/shared/src/permissions.ts`, proteja a rota com `@RequirePermission(PERMISSIONS.X)` e conceda aos papéis em `DEFAULT_ROLES` (ou com um `INSERT` em `RolePermission`). Adicionar um papel: dois `INSERT`s (`Role`, `RolePermission`) ou um upsert do Prisma no seed, sem mudar código. Passo a passo com SQL e testes: [docs/engineering/rbac.md](docs/engineering/rbac.md) (inglês).

## Testes

```bash
npm test                          # shared + API + web + E2E em um único comando
npm test -w @leiloes/shared       # Vitest (funções do contrato: regras, dinheiro, papéis)
npm test -w @leiloes/api          # Jest + @swc/jest (testes de integração em PostgreSQL real)
npm test -w @leiloes/web          # Vitest + Testing Library (inclui o teste de paridade do i18n)
npm test -w @leiloes/e2e          # Playwright contra API + web + PostgreSQL reais
npm run demo -w @leiloes/e2e      # vídeos de demonstração narrados -> docs/delivery/videos
```

- **API:** cada suíte recebe um banco próprio clonado de um template já migrado. Crie-o uma vez (precisa de `psql` e de um usuário do PostgreSQL que possa criar bancos): `npm run db:template -w @leiloes/api`. Os scripts assumem `postgresql://lucascosta@localhost:5432`; aponte para outro com `TEST_DB_ADMIN_URL` (API) e `E2E_DB_ADMIN_URL` (E2E), por exemplo `postgresql://postgres:postgres@localhost:5432`.
- **E2E:** na primeira vez rode `npx playwright install chromium`. A configuração compila e sobe a API na porta 3201 (`TEST_MODE=1`, banco `leiloes_e2e`, recriado a cada execução) e a web na 5201; o Turnstile usa as chaves de teste da Cloudflare; só o **relógio** (`/api/test/clock`) e o **catálogo externo** (`/api/test/catalog`) são simulados, então nenhum teste espera tempo real. Os testes criam seus próprios usuários e lotes, rodam em paralelo, usam vários contextos de navegador para usuários simultâneos e adulteram o banco direto com SQL. Um teste que falha deixa um relatório HTML com captura de tela e trace em `e2e/playwright-report`. Mais detalhes em [e2e/README.md](e2e/README.md).
- Toda regra de negócio (`BR-*`) e caso de uso (`UC*`) tem pelo menos um teste: [docs/product/use-cases-and-tests.md](docs/product/use-cases-and-tests.md); o resultado da validação fica em `docs/delivery`.
- `apps/api/src/seed/__tests__/seed.spec.ts` prova o seed: contagem por área, auditoria íntegra em todos os lotes, invariantes da carteira, privacidade do comprovante e idempotência.

## Limitações conhecidas e comportamentos inesperados

- **Dinheiro simulado.** Depósitos são falsos e creditados na hora; não há pagamento, nota fiscal nem recuperação de senha.
- **Sem edição de lote depois de publicado**, e um lote **com lances não pode ser cancelado** (não há fluxo de estorno). A tela de revisão avisa.
- **O líder não pode cobrir o próprio lance** (BR-BID-04); lance abaixo do mínimo, em lote encerrado ou sem saldo é recusado com um único motivo (a ordem das verificações é fixa, BR-BID-07).
- **Um lance nos últimos 2 minutos move o fim**, então um cronômetro pode crescer; depois de 10 minutos de prorrogação acumulada ele para de mexer.
- **A auditoria não protege contra quem tem o banco e o `AUDIT_SECRET`**, e a ponta da cadeia não é publicada em sistema externo. Se o segredo for perdido ou trocado, todo lote com histórico passa a indicar `TAMPERED`.
- **Os horários do seed são relativos ao momento em que ele roda**: os lotes de demonstração terminam sozinhos horas depois; rode o seed de novo antes de mostrá-los.
- **O leiloeiro não tem tela de carteira** (sem `wallet.view`); o valor recebido aparece no painel do leiloeiro. Conceder essa permissão é um `INSERT` em SQL.
- **Toda requisição exige Turnstile**, inclusive leituras da API: scripts precisam de um token ou do cookie do passe de leitura.
- **Instância única**: os eventos ao vivo chegam pelo processo ao qual o cliente está conectado; rode uma réplica (com mais, os dados continuam consistentes, os eventos ao vivo não).
- **A API em desenvolvimento também serve `apps/web/dist` quando existe** (build antigo pode confundir; apague a pasta ou aponte `WEB_DIST` para outro lugar).
- A busca precisa de acesso à internet para o Scryfall; com ele fora, só itens já consultados são oferecidos.
- O primeiro acesso depois de um deploy pode ser lento em hospedagens gratuitas (cold start).

## Declaração de uso de IA

Este projeto foi desenvolvido com agentes do **Claude Code** (Anthropic) sob a direção do autor: vários agentes coordenados, cada um dono de diretórios específicos (domínios do back-end, aplicação web, E2E, seed e entrega, documentação), sob as regras do [CLAUDE.md](CLAUDE.md).

- **Onde a IA foi usada:** o catálogo de requisitos e regras de negócio, a arquitetura e os documentos de engenharia, o schema e as migrações do Prisma, todos os domínios da API, a aplicação web e suas traduções, os testes unitários, de integração e E2E, o cenário de demonstração, os arquivos de Docker e deploy, e este README.
- **Como foi controlada:** a especificação do produto, a stack, as regras rígidas (tudo em inglês no código, i18n, estrutura por domínio, dinheiro em centavos, relógio único) e os critérios de aceite foram fixados de antemão; toda regra tem um id `BR-*` com pelo menos um teste automatizado; os agentes não podiam editar fora das próprias pastas; uma validação final rechecou o código, a matriz de rastreabilidade em `docs/delivery` e a precisão deste README contra o sistema em execução.
- **O que o autor revisa:** o autor definiu de antemão a especificação, a stack e as regras rígidas, dirige os agentes e revisa pessoalmente o que é entregue: os requisitos e as regras de negócio (`BR-*`), o resultado das suítes automatizadas (Jest, Vitest, Playwright), o comportamento em uma instância em execução e a precisão deste README. A saída dos agentes não é aceita sem essa revisão.

## Deploy

URL pública: `https://TODO-your-deploy-url` (placeholder). Guia: [docs/engineering/deploy.md](docs/engineering/deploy.md).
