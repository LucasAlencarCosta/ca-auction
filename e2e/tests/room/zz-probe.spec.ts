import { expect, test } from '../../support/fixtures';
import { createUser, placeBid } from '../../support/scenarios';
import { makeLot, gotoRoomLive, typeBid, bidSubmit, bidInput, bidError, expectPrice } from './ui';
test('probe race', async ({ auctioneer, bidderA, bidderB, db }) => {
  const opener = await createUser({ role: 'bidder', balanceCents: 100_000 });
  const lot = await makeLot(auctioneer.user);
  await placeBid(opener, lot.id, 11_000);
  await Promise.all([bidderA, bidderB].map((b) => gotoRoomLive(b.page, lot.id)));
  await Promise.all([bidderA, bidderB].map((b) => expectPrice(b.page, 11_000)));
  for (const b of [bidderA, bidderB]) await typeBid(b.page, 12_000);
  const t0 = Date.now();
  for (const [n, b] of [['A', bidderA], ['B', bidderB]] as const) {
    b.page.on('request', (r) => { if (r.url().includes('/bids')) console.log(`${Date.now() - t0} ${n} REQ ${r.method()} ${r.postData()}`); });
    b.page.on('response', async (r) => { if (r.url().includes('/bids')) console.log(`${Date.now() - t0} ${n} RES ${r.status()} ${(await r.text()).slice(0, 150)}`); });
    b.page.on('console', (m) => { if (m.text().startsWith('PROBE')) console.log(`${Date.now() - t0} ${n} ${m.text()}`); });
    b.page.on('websocket', (ws) => ws.on('framereceived', (f) => console.log(`${Date.now() - t0} ${n} WS ${String(f.payload).slice(0, 80)}`)));
  }
  await Promise.all([bidSubmit(bidderA.page).click(), bidSubmit(bidderB.page).click()]);
  await bidderA.page.waitForTimeout(3000);
  console.log('A value', await bidInput(bidderA.page).inputValue(), 'B value', await bidInput(bidderB.page).inputValue());
});
