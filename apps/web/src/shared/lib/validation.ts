import type { ZodError, ZodIssue } from 'zod';
import type { FieldError } from '../ui/FormField';

export type FieldErrors = Record<string, FieldError>;

/** Maps one zod issue to an i18n key under `common:validation.*` (the shared schemas' English messages are never shown). */
export function issueToFieldError(issue: ZodIssue): FieldError {
  switch (issue.code) {
    case 'invalid_string':
      return issue.validation === 'email' ? 'validation.email' : 'validation.invalid';
    case 'too_small':
      if (issue.type === 'string') return issue.minimum <= 1 ? 'validation.required' : { key: 'validation.tooShort', values: { min: issue.minimum } };
      return 'validation.positive';
    case 'too_big':
      return issue.type === 'string' ? { key: 'validation.tooLong', values: { max: issue.maximum } } : 'validation.invalid';
    case 'invalid_type':
      return issue.received === 'undefined' || issue.received === 'null' ? 'validation.required' : 'validation.invalid';
    default:
      return 'validation.invalid';
  }
}

/** First error per field from a zod failure. */
export function zodFieldErrors(error: ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path.join('.');
    if (field && !(field in out)) out[field] = issueToFieldError(issue);
  }
  return out;
}

/** Field errors from an API VALIDATION_FAILED body (`data.fields = [{ field, message }]`); messages are generic, never shown. */
export function apiFieldErrors(data: Record<string, unknown> | undefined): FieldErrors {
  const out: FieldErrors = {};
  const fields = data?.fields;
  if (!Array.isArray(fields)) return out;
  for (const f of fields) {
    const name = typeof f === 'string' ? f : typeof f === 'object' && f && 'field' in f ? String((f as { field: unknown }).field) : '';
    if (name && !(name in out)) out[name] = 'validation.invalid';
  }
  return out;
}
