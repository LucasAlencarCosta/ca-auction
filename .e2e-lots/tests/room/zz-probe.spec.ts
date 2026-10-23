import { expect, test } from '../../support/fixtures';
import { createUser, placeBid } from '../../support/scenarios';
import { makeLot, gotoRoomLive, typeBid, bidSubmit, bidInput, bidError, expectPrice } from './ui';
test('probe typed value vs incoming bid then submit', async ({ auctioneer, bidderA, bidderB, db }) => {
  const lot = await makeLot(auctioneer.user);
  await gotoRoomLive(bidderA.page, lot.id);
  await typeBid(bidderA.page, 12_000);
  await placeBid(bidderB.user, lot.id, 12_000);
  await expectPrice(bidderA.page, 12_000);
  console.log('before submit', await bidInput(bidderA.page).inputValue());
  await bidSubmit(bidderA.page).click();
  for (let i = 0; i < 30; i++) { console.log(i, await bidInput(bidderA.page).inputValue(), await bidError(bidderA.page).count()); await bidderA.page.waitForTimeout(150); }
});
