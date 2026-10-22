import { describe, expect, it } from 'vitest';
import { loginSchema, registerSchema } from '@leiloes/shared';
import { apiFieldErrors, zodFieldErrors } from './validation';

describe('validation mapping', () => {
  it('maps zod issues to i18n keys (never to English messages)', () => {
    const r = registerSchema.safeParse({ displayName: '', email: 'nope', password: 'short', role: '' });
    expect(r.success).toBe(false);
    if (r.success) return;
    const errors = zodFieldErrors(r.error);
    expect(errors.displayName).toEqual({ key: 'validation.tooShort', values: { min: 2 } });
    expect(errors.email).toBe('validation.email');
    expect(errors.password).toEqual({ key: 'validation.tooShort', values: { min: 8 } });
    expect(errors.role).toBe('validation.required');
  });

  it('treats missing values as required', () => {
    const r = loginSchema.safeParse({});
    if (r.success) throw new Error('expected failure');
    expect(zodFieldErrors(r.error)).toEqual({ email: 'validation.required', password: 'validation.required' });
  });

  it('reads field names from API VALIDATION_FAILED data', () => {
    expect(apiFieldErrors({ fields: [{ field: 'role', message: 'Role not available for sign-up.' }, 'email'] })).toEqual({
      role: 'validation.invalid',
      email: 'validation.invalid',
    });
    expect(apiFieldErrors(undefined)).toEqual({});
  });
});
