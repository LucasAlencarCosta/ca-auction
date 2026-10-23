/** Reads the environment on demand (lets tests change variables). */
export const cfg = () => ({
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://lucascosta@localhost:5432/leiloes',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-jwt-secret-change-me',
  auditSecret: process.env.AUDIT_SECRET ?? 'dev-audit-secret-change-me',
  pseudonymSecret: process.env.PSEUDONYM_SECRET ?? 'dev-pseudonym-secret-change-me',
  turnstile: {
    // BR-QA-12: dev and E2E use Cloudflare's published test keys (the default below always validates)
    secretKey: process.env.TURNSTILE_SECRET_KEY ?? '1x0000000000000000000000000000000AA',
    // false only in tests of other domains; Turnstile tests turn it back on
    enforce: (process.env.TURNSTILE_ENFORCE ?? '1') !== '0',
  },
  testMode: process.env.TEST_MODE === '1',
});

/** Development defaults of the secrets. Refused in production by assertSafeConfig(). */
export const DEV_SECRET_DEFAULTS = {
  JWT_SECRET: 'dev-jwt-secret-change-me',
  AUDIT_SECRET: 'dev-audit-secret-change-me',
  PSEUDONYM_SECRET: 'dev-pseudonym-secret-change-me',
} as const;

/** Problems that make the configuration unsafe for a public (production) deployment. Empty outside production. */
export function unsafeConfigProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  if (env.NODE_ENV !== 'production') return [];
  const problems: string[] = [];
  if (env.TEST_MODE === '1') problems.push('TEST_MODE=1 exposes /api/test/* (reset, clock); it must be 0 or unset');
  for (const [name, devDefault] of Object.entries(DEV_SECRET_DEFAULTS)) {
    const value = env[name];
    if (value === undefined || value.trim() === '') problems.push(`${name} is not set (generate one with: openssl rand -hex 32)`);
    else if (value === devDefault) problems.push(`${name} equals the development default (generate one with: openssl rand -hex 32)`);
  }
  if (env.TURNSTILE_ENFORCE === '0') problems.push('TURNSTILE_ENFORCE=0 disables the Turnstile guard; it is for unit tests only');
  return problems;
}

/** Fails fast at startup when NODE_ENV=production with an unsafe configuration (see docs/engineering/deploy.md). */
export function assertSafeConfig(env: NodeJS.ProcessEnv = process.env): void {
  const problems = unsafeConfigProblems(env);
  if (problems.length) {
    throw new Error(`Refusing to start with an unsafe production configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
}
