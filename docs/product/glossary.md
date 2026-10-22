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
