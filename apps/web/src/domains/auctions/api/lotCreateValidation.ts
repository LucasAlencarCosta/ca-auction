import { createLotSchema, RULES, type CatalogItem, type CreateLotInput } from '@leiloes/shared';
import { apiFieldErrors, zodFieldErrors, type FieldErrors } from '@/shared/lib/validation';
import { MIN_DURATION_MINUTES, parseLocalDateTime, resolveEndMs, resolveStartMs, type LotConditions } from './lotCreateTime';

const MAX_DESCRIPTION = 1000;

/**
 * Client-side mirror of the lot rules (BR-LOT-02/03). Field names are the ones of CreateLotInput so server
 * `VALIDATION_FAILED` fields map straight onto them. Error values are i18n keys (FormField translates them).
 */
export function validateConditions(c: LotConditions, nowMs: number): FieldErrors {
  const errors: FieldErrors = {};

  if (c.startingBidCents == null) errors.startingBidCents = 'auctions:newLot.errors.amountInvalid';
  else if (c.startingBidCents <= 0) errors.startingBidCents = 'validation.positive';
  if (c.minIncrementCents == null) errors.minIncrementCents = 'auctions:newLot.errors.amountInvalid';
  else if (c.minIncrementCents <= 0) errors.minIncrementCents = 'validation.positive';

  let startMs: number | null = null;
  if (c.startMode === 'SCHEDULED') {
    startMs = parseLocalDateTime(c.startDate, c.startTime);
    if (startMs == null) errors.startsAt = 'auctions:newLot.errors.startRequired';
    else if (startMs < nowMs) errors.startsAt = 'auctions:newLot.errors.startInPast'; // "now" opens right away, never in the past
  } else {
    startMs = resolveStartMs(c, nowMs);
  }

  const endMs = resolveEndMs(c);
  if (endMs == null) errors.endsAt = 'auctions:newLot.errors.endRequired';
  else if (startMs != null && !errors.startsAt) {
    if (endMs <= startMs) errors.endsAt = 'auctions:newLot.errors.endBeforeStart';
    else if (endMs - startMs < RULES.MIN_LOT_DURATION_MS) {
      errors.endsAt = { key: 'auctions:newLot.errors.durationTooShort', values: { minutes: MIN_DURATION_MINUTES } };
    }
  } else if (endMs != null && endMs < nowMs) {
    errors.endsAt = 'auctions:newLot.errors.endInPast';
  }

  if (c.description.length > MAX_DESCRIPTION) errors.description = { key: 'validation.tooLong', values: { max: MAX_DESCRIPTION } };
  return errors;
}

/** Builds the POST /lots body from the draft (dates leave the form as UTC ISO strings), or null if a date is unusable. */
export function toCreateLotInput(item: Pick<CatalogItem, 'source' | 'sourceId'>, c: LotConditions): CreateLotInput | null {
  const endMs = resolveEndMs(c);
  if (endMs == null || c.startingBidCents == null || c.minIncrementCents == null) return null;
  const startMs = c.startMode === 'SCHEDULED' ? parseLocalDateTime(c.startDate, c.startTime) : null;
  if (c.startMode === 'SCHEDULED' && startMs == null) return null;
  const description = c.description.trim();
  return {
    source: item.source,
    sourceItemId: item.sourceId,
    startingBidCents: c.startingBidCents,
    minIncrementCents: c.minIncrementCents,
    startMode: c.startMode,
    ...(startMs != null ? { startsAt: new Date(startMs).toISOString() } : {}),
    endsAt: new Date(endMs).toISOString(),
    ...(description ? { description } : {}),
  };
}

/** Full validation: business rules first, then the shared zod schema as a safety net. */
export function validateLot(item: Pick<CatalogItem, 'source' | 'sourceId'>, c: LotConditions, nowMs: number): FieldErrors {
  const errors = validateConditions(c, nowMs);
  if (Object.keys(errors).length > 0) return errors;
  const input = toCreateLotInput(item, c);
  if (!input) return { endsAt: 'auctions:newLot.errors.endRequired' };
  const parsed = createLotSchema.safeParse(input);
  return parsed.success ? {} : zodFieldErrors(parsed.error);
}

const SERVER_FALLBACK: FieldErrors = {
  startingBidCents: 'validation.positive',
  minIncrementCents: 'validation.positive',
  startsAt: 'auctions:newLot.errors.startRejected',
  endsAt: 'auctions:newLot.errors.endRejected',
};

/**
 * Maps a server VALIDATION_FAILED (`data.fields`) onto form fields. The API message is English-only, so the text shown is
 * the client rule that explains it (e.g. "the start time already passed") or a generic per-field fallback.
 */
export function mapServerFieldErrors(data: Record<string, unknown> | undefined, c: LotConditions, nowMs: number): FieldErrors {
  const client = validateConditions(c, nowMs);
  const out: FieldErrors = {};
  for (const field of Object.keys(apiFieldErrors(data))) {
    out[field] = client[field] ?? SERVER_FALLBACK[field] ?? 'validation.invalid';
  }
  return out;
}
