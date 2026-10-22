# Contrato front ↔ back (F00)

Tipos, rotas, erros e eventos vivem em `packages/shared/src` (fonte da verdade; importe de `@leiloes/shared`). Este arquivo descreve o comportamento.

## Convenções
- Prefixo `/api`. JSON. Valores em **centavos** (inteiro). Datas ISO-8601 UTC. Toda lista é paginada (`?page=1`, `RULES.PAGE_SIZE`) e devolve `Page<T>`.
- **Erro**: sempre `{ code, message, data? }` (`ApiError`), com o status HTTP do catálogo (`ERRORS`). O front nunca recalcula regra para explicar recusa.
- **Relógio**: toda resposta de lote traz `serverNow`; a contagem usa o relógio do servidor (RN-TMP-04).
- **Sessão**: cookie httpOnly `session` (JWT, 7 dias), SameSite=Lax. **Turnstile** (RN-SEG): escritas (POST/PUT/PATCH/DELETE) levam o cabeçalho `cf-turnstile-response` com token NOVO; leituras (GET) e o handshake do socket exigem o cookie `ts_pass` (passe de 4 min, emitido por `POST /api/turnstile/verify`). Sem isso → 403 `TURNSTILE_FALHOU`. Isentas: `GET /api/health`, `POST /api/turnstile/verify`, `/api/test/*` (só com TEST_MODE=1).
- **Idempotência**: `idempotencyKey` opcional em lance e depósito; repetir a mesma chave não duplica (devolve o resultado original).
- **Permissão**: rotas com permissão exigem login (401 `AUTENTICACAO_NECESSARIA`) e a permissão (403 `PAPEL_NAO_PERMITIDO`). Sem permissão listada = pública.

## Operações
| Operação | Rota | Permissão | Entrada | Saída | Recusas |
|---|---|---|---|---|---|
| Verificar Turnstile | POST /turnstile/verify | — | `{token}` | 204 + cookie `ts_pass` | TURNSTILE_FALHOU |
| Hora do servidor | GET /time | — | — | `{serverNow}` | |
| Cadastrar | POST /auth/register | — | RegisterInput | 201 PublicUser + sessão | EMAIL_JA_CADASTRADO, DADOS_INVALIDOS (papel não liberado também) |
| Entrar | POST /auth/login | — | LoginInput | PublicUser + sessão | CREDENCIAIS_INVALIDAS |
| Sair | POST /auth/logout | — | — | 204 | |
| Quem sou eu | GET /auth/me | — | — | `{user: PublicUser \| null}` | |
| Papéis do cadastro | GET /auth/roles | — | — | `{roles: {name}[]}` (só publicSignup) | |
| Ver carteira | GET /wallet | carteira.ver | — | Wallet | |
| Depositar | POST /wallet/deposit | carteira.depositar | DepositInput | Wallet | DEPOSITO_VALOR_INVALIDO |
| Extrato | GET /wallet/entries | carteira.ver | page | Page<WalletEntryView> | |
| Buscar itens | GET /catalog/search?q&page | catalogo.buscar | q, page | `{items: CatalogItem[], page, total, fromCache}` | BUSCA_INDISPONIVEL(data.recent), BUSCA_LIMITE_ATINGIDO(data.retryAfterSec) |
| Itens recentes | GET /catalog/recent | catalogo.buscar | — | `{items: CatalogItem[]}` | |
| Ver item | GET /catalog/items/:source/:id | catalogo.buscar | — | CatalogItem | ITEM_INDISPONIVEL |
| Criar lote | POST /lots | lote.criar | CreateLotInput | 201 LotRoom | DADOS_INVALIDOS(data.fields), LOTE_ITEM_JA_EM_LEILAO, ITEM_INDISPONIVEL |
| Vitrine | GET /lots?area=live\|scheduled\|ended&page&q&minCents&maxCents&endsWithinMin | — | | `Page<LotSummary> & {counts:{live,scheduled,ended}}` | |
| Meus lotes | GET /lots/mine?state&page | lotes.proprios.ver | | SellerPanel | |
| Ver lote (sala) | GET /lots/:id | — | | LotRoom (`viewer` só se logado) | LOTE_NAO_ENCONTRADO |
| Cancelar lote | POST /lots/:id/cancel | lote.cancelar | — | LotRoom | LOTE_CANCELAR_COM_LANCES, LOTE_CANCELAR_ENCERRADO, LOTE_NAO_E_SEU, LOTE_NAO_ENCONTRADO |
| Dar lance | POST /lots/:id/bids | lance.dar | BidInput | PlaceBidResult | todos os LANCE_* (ver RN-LAN-07) |
| Auditoria | GET /lots/:id/audit | — | | AuditView | LOTE_NAO_ENCONTRADO |
| Meus lances | GET /me/bids?tab=participating\|history&page | arremates.ver | | Page<MyBidItem> | |
| Comprovante | GET /receipts/:code | — | | ReceiptView | COMPROVANTE_NAO_ENCONTRADO |

Vitrine: ordem `live` = fim vigente mais próximo; `scheduled` = início mais próximo; `ended` = mais recentes. Cancelados nunca aparecem. Resposta traz `counts` das três áreas.

## Tempo real (Socket.IO, caminho padrão `/socket.io`)
Só logados (handshake exige `session` + `ts_pass`; senão recusa). Visitantes usam `GET /lots/:id` a cada `RULES.VISITOR_POLL_MS` e a vitrine a cada `RULES.VITRINE_POLL_MS`.
- Cliente → servidor: `lot:join {lotId}` (servidor responde `lot:snapshot` = LotRoom com `viewer`), `lot:leave {lotId}`. Ao reconectar o cliente reenvia `lot:join` e recebe foto completa nova.
- Servidor → sala `lot:{id}`: `lot:bid` (LotBidEvent), `lot:extended`, `lot:opened`, `lot:closed`, `lot:cancelled`.
- Servidor → sala `user:{id}`: `wallet:updated` (Wallet), `lot:outbid` (OutbidEvent).
- Eventos carregam `bid.seq`/`serverNow`; o cliente ignora repetidos/fora de ordem. A resposta do `POST /bids` já vale como atualização.

## Endpoints de teste (TEST_MODE=1, nunca em produção)
`POST /api/test/reset` (apaga tudo e semeia o cenário base), `POST /api/test/clock` `{now?: iso, advanceMs?: number, reset?: true}` → `{serverNow}`, `POST /api/test/run-closer` (executa já o fechamento de lotes vencidos), `POST /api/test/catalog` `{mode: 'normal'|'down'|'rate_limited'|'no_image'|'no_title', missingIds?: string[]}`.
Adulteração do histórico nos testes é feita direto no banco (RN-QLD-10).
