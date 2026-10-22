# Glossário PT → EN (identificadores de código)

| Português | English (code) | Observação |
|---|---|---|
| leiloeiro | auctioneer | papel (role) `auctioneer` |
| licitante | bidder | papel (role) `bidder` |
| visitante | visitor | sem sessão |
| lote | lot | |
| lance | bid | |
| lance atual / lance inicial / incremento mínimo | current bid / starting bid / minimum increment | `currentBidCents`, `startingBidCents`, `minIncrementCents` |
| saldo total / comprometido / disponível | total / committed / available balance | `totalCents`, `committedCents`, `availableCents` |
| carteira | wallet | domínio `payments` |
| arremate | winning sale (`SOLD`) | resultado do lote |
| comprovante | receipt | |
| liquidação | settlement | |
| prorrogação (anti-sniping) | extension | `extendedMs` |
| vitrine | showcase | áreas: live, scheduled, ended |
| sala do lote | lot room | `LotRoom` |
| auditoria | audit | domínio `audit`; status `INTACT` / `TAMPERED` |
| pseudônimo | pseudonym | código de 4 caracteres (ex.: `7F3A`) |
| agendado / ao vivo / encerrado / cancelado | SCHEDULED / LIVE / ENDED / CANCELLED | `LotState` |
| ganhando / superado / vencido / perdido | LEADING / OUTBID / WON / LOST | `ViewerStatus` |

## Termos técnicos usados na documentação de produto

| Português | English (code) | Observação |
|---|---|---|
| lance inicial / incremento mínimo | starting bid / minimum increment | primeiro lance ≥ inicial; seguintes ≥ atual + incremento (`BR-BID-02`, `BR-BID-03`) |
| fim vigente | current end (`endsAt`) | fim original + prorrogações; exclusivo para lances (`BR-BID-01`) |
| janela de prorrogação | extension window | últimos 2 min (`EXTENSION_WINDOW_MS`) |
| teto de prorrogação | extension cap | 10 min acumulados (`MAX_TOTAL_EXTENSION_MS`) |
| extrato | ledger / wallet entries | tipos `DEPOSIT`, `COMMIT`, `RELEASE`, `SETTLEMENT_DEBIT`, `SETTLEMENT_CREDIT` |
| arrematado / sem vencedor | `SOLD` / `UNSOLD` | resultado do lote encerrado (`LotOutcome`) |
| impressão digital do histórico | `chainHead` | hash do último elo da cadeia de auditoria, gravado no lote e no comprovante |
| elo / cadeia de hashes | chain entry / hash chain | `seq`, `prevHash`, `hash` (HMAC-SHA256) |
| selo íntegro / adulterado | `INTACT` / `TAMPERED` | recalculado a cada acesso (`BR-AUD-02`) |
| chave de idempotência | `idempotencyKey` | evita lance ou depósito duplicado (`BR-BID-09`) |
| permissão / papel | permission / role | papéis são conjuntos de permissões, armazenados como dados (`BR-RBAC`) |
| cadastro público | `publicSignup` | indica se o papel pode ser escolhido no cadastro |
| token de escrita (Turnstile) | write token (`cf-turnstile-response`) | novo e de uso único em cada POST/PUT/PATCH/DELETE |
| passe de leitura (Turnstile) | read pass (`ts_pass`) | cookie assinado de 4 min para GET e socket |
| consulta periódica | polling | visitantes 5 s (`VISITOR_POLL_MS`), vitrine 10 s (`SHOWCASE_POLL_MS`) |
| tempo real | realtime (Socket.IO) | somente usuários logados |
| leitura pública | public read | rotas GET sem login (vitrine, sala, auditoria, comprovante) |
| fonte do item | item source | origem externa do item (Scryfall) |
