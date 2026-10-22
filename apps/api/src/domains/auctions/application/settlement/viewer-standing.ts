import { ViewerStatus } from '@leiloes/shared';

export interface Standing { status: ViewerStatus; rank: number | null; myHighestCents: number | null }

/**
 * Viewer ranking rules shared with LotsReadService.getRoom: highest bid per bidder, rank 1 = highest.
 * `ended` is the derived state (BR-LOT-05); WON/LOST need the closed outcome, otherwise the leader is still LEADING.
 */
export function viewerStanding(
  viewerId: string,
  bids: { bidderId: string; amountCents: number }[],
  lot: { leaderId: string | null; winnerId: string | null; outcome: string | null },
  ended: boolean,
): Standing {
  const highest = new Map<string, number>();
  for (const b of bids) highest.set(b.bidderId, Math.max(highest.get(b.bidderId) ?? 0, b.amountCents));
  const mine = highest.get(viewerId) ?? null;
  if (mine == null) return { status: 'NONE', rank: null, myHighestCents: null };
  const ranking = [...highest.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  let status: ViewerStatus;
  if (ended && lot.outcome) status = lot.winnerId === viewerId ? 'WON' : 'LOST';
  else status = lot.leaderId === viewerId ? 'LEADING' : ended ? 'LOST' : 'OUTBID';
  return { status, rank: ranking.indexOf(viewerId) + 1, myHighestCents: mine };
}
