import { randomBytes } from 'node:crypto';
import { API, RULES, type CreateLotInput, type LotRoom, type PlaceBidResult, type Wallet } from '@leiloes/shared';
import { ApiClient, ApiRequestError, errorCode, type ApiResponse } from './api';
import { CARD_POOL } from './cards';
import type { ClockControl } from './clock';
import type { TestDb } from './db';
import { DEFAULT_PASSWORD } from './env';

/**
 * High-level data helpers written against docs/engineering/api-contract.md. They go through the REAL API
 * (so rules, ledger and audit chain are exercised); only the clock and the external catalog are simulated.
 */
export type Role = 'bidder' | 'auctioneer';

export interface TestUser {
  id: string;
  email: string;
  password: string;
  displayName: string;
  role: Role;
  /** HTTP client already signed in as this user (own cookie jar). */
  api: ApiClient;
}

export const uniqueId = () => randomBytes(4).toString('hex');

/** Creates a user through the API (sign-up + optional balance). Bidders deposit via the API; other roles need `db`. */
export async function createUser(opts: { role: Role; balanceCents?: number; displayName?: string; email?: string; password?: string; db?: TestDb }): Promise<TestUser> {
  const api = new ApiClient();
  const tag = uniqueId();
  const email = opts.email ?? `e2e-${Date.now().toString(36)}-${tag}@example.test`;
  const password = opts.password ?? DEFAULT_PASSWORD;
  const displayName = opts.displayName ?? `${opts.role === 'bidder' ? 'Bidder' : 'Auctioneer'} ${tag}`;
  const pub = await api.register({ displayName, email, password, role: opts.role });
  const user: TestUser = { id: pub.id, email, password, displayName, role: opts.role, api };
  if (opts.balanceCents) await fund(user, opts.balanceCents, opts.db);
  return user;
}

/** Adds balance: through POST /wallet/deposit when the role may deposit (ledger entries), otherwise straight in the database. */
export async function fund(user: TestUser, cents: number, db?: TestDb): Promise<void> {
  if (user.role === 'bidder') {
    let left = cents;
    while (left > 0) {
      const part = Math.min(left, RULES.MAX_DEPOSIT_CENTS);
      await user.api.postJson(API.walletDeposit, { amountCents: part, idempotencyKey: `fund-${uniqueId()}-${uniqueId()}` });
      left -= part;
    }
    return;
  }
  if (!db) throw new Error(`fund(): role ${user.role} cannot deposit; pass a TestDb`);
  const row = await db.wallet(user.id);
  await db.setWalletTotal(user.id, (row?.totalCents ?? 0) + cents);
}

export const getWallet = (user: TestUser) => user.api.getJson<Wallet>(API.wallet);

// ---------------------------------------------------------------- lots

let cardCursor = Math.floor(Math.random() * CARD_POOL.length);
/** Next real catalog item id; callers on different workers start at random positions to avoid clashes (BR-LOT-10). */
export function nextCardId(): string { return CARD_POOL[cardCursor++ % CARD_POOL.length].id; }

export interface CreateLotOptions {
  seller: TestUser;
  clock: ClockControl;
  /** Defaults to a fresh item from the card pool. */
  sourceItemId?: string;
  source?: string;
  startingBidCents?: number;
  minIncrementCents?: number;
  /** Delay before the lot opens. 0 (default) = start now; > 0 = scheduled. */
  startsInMs?: number;
  /** Duration from the start. Default 3 hours (long enough that other parallel tests never end it by accident). */
  durationMs?: number;
  description?: string;
  /** Raw fields merged over the request body (to provoke validation refusals). */
  override?: Partial<Record<keyof CreateLotInput, unknown>>;
}

export const HOUR = 3_600_000;
export const MINUTE = 60_000;

/** POST /lots with times relative to the SERVER clock; returns the raw response (use for refusal tests). */
export async function postLot(o: CreateLotOptions): Promise<ApiResponse<LotRoom>> {
  const now = await o.clock.now();
  const scheduled = (o.startsInMs ?? 0) > 0;
  const startsAt = new Date(now.getTime() + (o.startsInMs ?? 0));
  const endsAt = new Date(startsAt.getTime() + (o.durationMs ?? 3 * HOUR));
  const body = {
    source: o.source ?? 'scryfall',
    sourceItemId: o.sourceItemId ?? nextCardId(),
    startingBidCents: o.startingBidCents ?? 10_000,
    minIncrementCents: o.minIncrementCents ?? 1_000,
    startMode: scheduled ? 'SCHEDULED' : 'NOW',
    ...(scheduled ? { startsAt: startsAt.toISOString() } : {}),
    endsAt: endsAt.toISOString(),
    ...(o.description ? { description: o.description } : {}),
    ...o.override,
  };
  return o.seller.api.post<LotRoom>(API.lots, body);
}

/** Creates a lot or throws. Without an explicit item, retries with the next card if one is already in an active lot. */
export async function createLot(o: CreateLotOptions): Promise<LotRoom> {
  for (let attempt = 0; ; attempt++) {
    const res = await postLot(o);
    if (res.ok) return res.body;
    if (!o.sourceItemId && errorCode(res) === 'LOT_ITEM_ALREADY_AUCTIONED' && attempt < 20) continue;
    throw new ApiRequestError('POST', API.lots, res);
  }
}

export const getLot = (user: { api: ApiClient }, lotId: string) => user.api.getJson<LotRoom>(API.lot(lotId));

// ---------------------------------------------------------------- bids

/** Raw bid response (use to assert refusals by `body.code`). */
export function tryBid(bidder: TestUser, lotId: string, amountCents: number, idempotencyKey?: string): Promise<ApiResponse<PlaceBidResult>> {
  return bidder.api.post<PlaceBidResult>(API.lotBids(lotId), { amountCents, ...(idempotencyKey ? { idempotencyKey } : {}) });
}

/** Places a bid or throws. */
export async function placeBid(bidder: TestUser, lotId: string, amountCents: number, idempotencyKey?: string): Promise<PlaceBidResult> {
  const res = await tryBid(bidder, lotId, amountCents, idempotencyKey);
  if (!res.ok) throw new ApiRequestError('POST', API.lotBids(lotId), res);
  return res.body;
}

// ---------------------------------------------------------------- time travel (needs the exclusive clock fixture)

/** Opens a scheduled lot: moves the clock just past `startsAt`. */
export async function openLot(clock: ClockControl, lot: Pick<LotRoom, 'startsAt'>): Promise<void> {
  await clock.setNow(new Date(new Date(lot.startsAt).getTime() + 1_000));
}

/** Moves the clock so that `remainingMs` are left before the lot's CURRENT end (re-read the lot after extensions). */
export async function leaveRemaining(clock: ClockControl, lot: Pick<LotRoom, 'endsAt'>, remainingMs: number): Promise<void> {
  await clock.setNow(new Date(new Date(lot.endsAt).getTime() - remainingMs));
}

/** Ends a lot: clock just past the current end, then runs the closer (settlement, receipt). Returns the re-read lot. */
export async function endLot(clock: ClockControl, lot: Pick<LotRoom, 'id' | 'endsAt'>, reader: { api: ApiClient }): Promise<LotRoom> {
  await clock.setNow(new Date(new Date(lot.endsAt).getTime() + 1_000));
  await clock.runCloser();
  return getLot(reader, lot.id);
}
