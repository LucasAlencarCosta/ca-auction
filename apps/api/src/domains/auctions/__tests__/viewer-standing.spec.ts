import { viewerStanding } from '../application/viewer-standing';

const bids = [
  { bidderId: 'a', amountCents: 1000 },
  { bidderId: 'b', amountCents: 1500 },
  { bidderId: 'a', amountCents: 2000 },
  { bidderId: 'c', amountCents: 1200 },
];
const live = { leaderId: 'a', winnerId: null, outcome: null };

describe('viewerStanding (BR-BID-11 viewer ranking, single implementation)', () => {
  it('BR-BID-11: returns NONE with no rank when the viewer never bid', () => {
    expect(viewerStanding('z', bids, live, false)).toEqual({ status: 'NONE', rank: null, myHighestCents: null });
  });

  it('BR-BID-11: ranks bidders by their highest bid; the leader is 1st and LEADING', () => {
    expect(viewerStanding('a', bids, live, false)).toEqual({ status: 'LEADING', rank: 1, myHighestCents: 2000 });
  });

  it('BR-BID-11: uses the highest bid of the viewer, not the latest, and marks others OUTBID while live', () => {
    expect(viewerStanding('b', bids, live, false)).toEqual({ status: 'OUTBID', rank: 2, myHighestCents: 1500 });
    expect(viewerStanding('c', bids, live, false)).toEqual({ status: 'OUTBID', rank: 3, myHighestCents: 1200 });
  });

  it('after a closed SOLD outcome, the winner is WON and everyone else is LOST', () => {
    const closed = { leaderId: 'a', winnerId: 'a', outcome: 'SOLD' };
    expect(viewerStanding('a', bids, closed, true).status).toBe('WON');
    expect(viewerStanding('b', bids, closed, true).status).toBe('LOST');
  });

  it('when ended but not yet settled, the leader is still LEADING and the others are LOST', () => {
    expect(viewerStanding('a', bids, live, true).status).toBe('LEADING');
    expect(viewerStanding('b', bids, live, true).status).toBe('LOST');
  });
});
