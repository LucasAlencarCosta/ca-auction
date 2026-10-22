/**
 * Error catalog. The `code` is the stable contract; `message` is the English default (API answers in English only).
 * The web app translates by code (i18n key `errors.<CODE>`), using `data` for interpolation.
 */
export const ERRORS = {
  BID_LOT_NOT_STARTED: { status: 409, message: 'This lot has not started yet.' },
  BID_LOT_ENDED: { status: 409, message: 'This lot has already ended.' },
  BID_LOT_CANCELLED: { status: 409, message: 'This lot was cancelled.' },
  BID_ALREADY_LEADING: { status: 409, message: 'You are already winning this lot.' },
  BID_BELOW_MINIMUM: { status: 409, message: 'Your bid is below the minimum accepted.' },
  BID_INSUFFICIENT_BALANCE: { status: 409, message: 'Insufficient available balance for this bid.' },
  BID_AUCTIONEER_NOT_ALLOWED: { status: 403, message: 'Auctioneers cannot place bids.' },
  BID_INVALID_AMOUNT: { status: 400, message: 'Enter a valid amount with up to two decimal places.' },
  AUTH_REQUIRED: { status: 401, message: 'Sign in to continue.' },
  FORBIDDEN: { status: 403, message: 'Your profile cannot perform this action.' },
  LOT_NOT_FOUND: { status: 404, message: 'Lot not found.' },
  EMAIL_ALREADY_REGISTERED: { status: 409, message: 'An account with this email already exists.' },
  INVALID_CREDENTIALS: { status: 401, message: 'Incorrect email or password.' },
  VALIDATION_FAILED: { status: 400, message: 'Fix the indicated fields.' },
  DEPOSIT_INVALID_AMOUNT: { status: 400, message: 'Enter a deposit amount greater than zero with up to two decimal places.' },
  LOT_ITEM_ALREADY_AUCTIONED: { status: 409, message: 'This item is already in another active lot.' },
  LOT_CANCEL_HAS_BIDS: { status: 409, message: 'This lot already received bids and cannot be cancelled.' },
  LOT_CANCEL_ENDED: { status: 409, message: 'This lot has already ended.' },
  LOT_NOT_OWNED: { status: 403, message: 'You can only manage your own lots.' },
  SEARCH_UNAVAILABLE: { status: 503, message: 'Item search is unavailable right now. You can still use recently viewed items.' },
  SEARCH_RATE_LIMITED: { status: 429, message: 'Too many searches in a short time. Try again shortly.' },
  ITEM_UNAVAILABLE: { status: 404, message: 'This item is no longer available at the source.' },
  RECEIPT_NOT_FOUND: { status: 404, message: 'Receipt not found.' },
  TURNSTILE_FAILED: { status: 403, message: 'We could not confirm you are human. Try again.' },
  INTERNAL_ERROR: { status: 500, message: 'Something went wrong. Please try again shortly.' },
} as const;
export type ErrorCode = keyof typeof ERRORS;

/** Standard error body of every failed response. `data` carries useful details (minimum bid, balance, invalid fields...). */
export interface ApiError {
  code: ErrorCode;
  message: string;
  data?: Record<string, unknown>;
}
