import {
  API,
  type BidInput,
  type CreateLotInput,
  type LotRoom,
  type MyBidItem,
  type Page,
  type PlaceBidResult,
  type ReceiptView,
  type SellerPanel,
  type ShowcasePage,
} from '@leiloes/shared';
import { http } from '@/shared/lib/api';

export type LotArea = 'live' | 'scheduled' | 'ended';
export interface ShowcaseQuery {
  area?: LotArea;
  page?: number;
  q?: string;
  minCents?: number;
  maxCents?: number;
  endsWithinMin?: number;
}

export const auctionsEndpoints = {
  showcase: (query: ShowcaseQuery = {}) => http.get<ShowcasePage>(API.lots, { query: { ...query } }),
  mine: (query: { state?: string; page?: number } = {}) => http.get<SellerPanel>(API.lotsMine, { query: { ...query } }),
  room: (id: string) => http.get<LotRoom>(API.lot(id)),
  create: (input: CreateLotInput) => http.post<LotRoom>(API.lots, input),
  cancel: (id: string) => http.post<LotRoom>(API.lotCancel(id)),
  placeBid: (id: string, input: BidInput) => http.post<PlaceBidResult>(API.lotBids(id), input),
  myBids: (tab: 'participating' | 'history' = 'participating', page = 1) => http.get<Page<MyBidItem>>(API.myBids, { query: { tab, page } }),
  receipt: (code: string) => http.get<ReceiptView>(API.receipt(code)),
};
