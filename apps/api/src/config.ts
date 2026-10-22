/** Reads the environment on demand (lets tests change variables). */
export const cfg = () => ({
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://lucascosta@localhost:5432/leiloes',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-jwt-secret-change-me',
  auditSecret: process.env.AUDIT_SECRET ?? 'dev-audit-secret-change-me',
  pseudonymSecret: process.env.PSEUDONYM_SECRET ?? 'dev-pseudonym-secret-change-me',
  turnstile: {
    secretKey: process.env.TURNSTILE_SECRET_KEY ?? '1x0000000000000000000000000000000AA',
    // false only in tests of other domains; Turnstile tests turn it back on
    enforce: (process.env.TURNSTILE_ENFORCE ?? '1') !== '0',
  },
  testMode: process.env.TEST_MODE === '1',
});
