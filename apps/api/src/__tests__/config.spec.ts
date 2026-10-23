import { assertSafeConfig, unsafeConfigProblems, DEV_SECRET_DEFAULTS } from '../config';

const strong = {
  NODE_ENV: 'production',
  JWT_SECRET: 'a'.repeat(64),
  AUDIT_SECRET: 'b'.repeat(64),
  PSEUDONYM_SECRET: 'c'.repeat(64),
};

describe('assertSafeConfig (production safety)', () => {
  it('accepts a production configuration with strong secrets', () => {
    expect(() => assertSafeConfig(strong)).not.toThrow();
  });

  it('does nothing outside production, even with the development defaults and TEST_MODE=1', () => {
    expect(unsafeConfigProblems({ NODE_ENV: 'development', TEST_MODE: '1', TURNSTILE_ENFORCE: '0' })).toEqual([]);
    expect(() => assertSafeConfig({ TEST_MODE: '1' })).not.toThrow();
  });

  it('rejects TEST_MODE=1 in production', () => {
    expect(() => assertSafeConfig({ ...strong, TEST_MODE: '1' })).toThrow(/TEST_MODE/);
  });

  it('rejects TURNSTILE_ENFORCE=0 in production', () => {
    expect(() => assertSafeConfig({ ...strong, TURNSTILE_ENFORCE: '0' })).toThrow(/TURNSTILE_ENFORCE/);
  });

  it.each(Object.keys(DEV_SECRET_DEFAULTS))('rejects an unset or empty %s in production', (name) => {
    expect(() => assertSafeConfig({ ...strong, [name]: undefined })).toThrow(new RegExp(`${name} is not set`));
    expect(() => assertSafeConfig({ ...strong, [name]: '  ' })).toThrow(new RegExp(`${name} is not set`));
  });

  it.each(Object.entries(DEV_SECRET_DEFAULTS))('rejects the development default of %s in production', (name, value) => {
    expect(() => assertSafeConfig({ ...strong, [name]: value })).toThrow(new RegExp(`${name} equals the development default`));
  });

  it('reports every problem at once', () => {
    const problems = unsafeConfigProblems({ NODE_ENV: 'production', TEST_MODE: '1', TURNSTILE_ENFORCE: '0' });
    expect(problems).toHaveLength(5);
  });
});
