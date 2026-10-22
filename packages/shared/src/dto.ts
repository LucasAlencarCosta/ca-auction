import { z } from 'zod';
import { RULES, LotOutcome, LotState } from './rules';

// ---------- Requests (validated with zod on the API and in web forms) ----------
const cents = z.number().int().positive();
export const registerSchema = z.object({
  displayName: z.string().trim().min(2).max(60),
  email: z.string().trim().toLowerCase().email().max(120),
  password: z.string().min(RULES.MIN_PASSWORD_LENGTH).max(100),
  role: z.string().min(1), // must be a role with publicSignup=true (BR-RBAC-04)
});
export const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });
export const depositSchema = z.object({ amountCents: z.number().int().positive().max(RULES.MAX_DEPOSIT_CENTS), idempotencyKey: z.string().min(8).max(80).optional() });
export const bidSchema = z.object({ amountCents: cents, idempotencyKey: z.string().min(8).max(80).optional() });
export const createLotSchema = z.object({
  source: z.string().min(1),
  sourceItemId: z.string().min(1),
  startingBidCents: cents,
  minIncrementCents: cents,
  startMode: z.enum(['NOW', 'SCHEDULED']),
  startsAt: z.string().datetime().optional(), // required when SCHEDULED
  endsAt: z.string().datetime(),
  description: z.string().max(1000).optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type DepositInput = z.infer<typeof depositSchema>;
export type BidInput = z.infer<typeof bidSchema>;
export type CreateLotInput = z.infer<typeof createLotSchema>;

// ---------- Responses ----------
export interface PublicUser { id: string; displayName: string; role: string; permissions: string[] }
export interface Wallet { totalCents: number; committedCents: number; availableCents: number }
export type WalletEntryType = 'DEPOSIT' | 'COMMIT' | 'RELEASE' | 'SETTLEMENT_DEBIT' | 'SETTLEMENT_CREDIT';
export interface WalletEntryView { id: string; type: WalletEntryType; amountCents: number; lotId: string | null; lotTitle: string | null; createdAt: string }
export interface Page<T> { items: T[]; page: number; pageSize: number; total: number }

/**
 * Attribute keys are language-neutral; the web app translates them (i18n key `catalog:attributes.<key>`).
 * Known keys: set, rarity, releaseDate, type, artist.
 */
export interface ItemAttribute { key: string; value: string }

/** Normalized item (BR-EXT): the only format the rest of the system knows. */
export interface CatalogItem {
  source: string;
  sourceId: string;
  title: string;
  subtitle: string; // e.g. "Vintage Masters · 2014"
  imageUrl: string | null;
  attributes: ItemAttribute[];
  sourceUrl: string;
  inActiveLot: boolean; // BR-LOT-10: already in a Scheduled/Live lot
  fromCache: boolean;
}

export interface LotSummary {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  state: LotState;
  startsAt: string;
  endsAt: string; // current end
  startingBidCents: number;
  currentBidCents: number | null;
  minNextBidCents: number;
  bidCount: number;
  sellerName: string;
  outcome: LotOutcome | null;
  finalCents: number | null;
  winnerPseudonym: string | null;
}
export interface BidRow { seq: number; pseudonym: string; amountCents: number; at: string }
export type ViewerStatus = 'NONE' | 'LEADING' | 'OUTBID' | 'WON' | 'LOST';
export interface LotRoom extends LotSummary {
  description: string | null;
  attributes: ItemAttribute[];
  source: string;
  sourceUrl: string;
  minIncrementCents: number;
  originalEndsAt: string;
  extendedMs: number;
  serverNow: string; // BR-TIME-04: countdown follows the server clock
  leaderPseudonym: string | null;
  history: BidRow[]; // most recent first
  receiptCode: string | null; // only for the winner
  viewer: null | { pseudonym: string; status: ViewerStatus; rank: number | null; myHighestCents: number | null };
}
export interface PlaceBidResult { bid: BidRow; lot: LotRoom; wallet: Wallet }

export type AuditStatus = 'INTACT' | 'TAMPERED';
export type AuditEventType = 'BID' | 'EXTENSION' | 'CANCELLED' | 'CLOSED';
export interface AuditRow {
  seq: number;
  type: AuditEventType;
  pseudonym: string | null;
  amountCents: number | null;
  at: string;
  meta: Record<string, unknown> | null; // e.g. { addedMs }, { outcome } - the web app turns it into text
  ok: boolean; // false from the break point on (BR-AUD-05)
}
export interface AuditView {
  lot: LotSummary & { minIncrementCents: number; originalEndsAt: string };
  status: AuditStatus;
  firstBrokenSeq: number | null;
  verifiedAt: string;
  entries: AuditRow[];
}
export interface ReceiptView {
  code: string;
  lotId: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  finalCents: number;
  issuedAt: string;
  sellerName: string;
  winnerPseudonym: string;
  bidCount: number;
  source: string;
  chainHead: string; // history fingerprint (BR-AUD-04)
}
export type MyBidItem = LotSummary & { viewerStatus: ViewerStatus; rank: number | null; myHighestCents: number; receiptCode: string | null };
export interface SellerLotRow extends LotSummary { canCancel: boolean }
export interface SellerPanel { totalReceivedCents: number; counts: { live: number; scheduled: number; ended: number; cancelled: number }; lots: Page<SellerLotRow> }
export interface ShowcasePage extends Page<LotSummary> { counts: { live: number; scheduled: number; ended: number } }
