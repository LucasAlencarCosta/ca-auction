/** Lê o ambiente sob demanda (permite trocar variáveis nos testes). */
export const cfg = () => ({
  port: Number(process.env.PORT ?? 3001),
  databaseUrl: process.env.DATABASE_URL ?? 'postgresql://lucascosta@localhost:5432/leiloes',
  jwtSecret: process.env.JWT_SECRET ?? 'dev-jwt-secret-change-me',
  auditSecret: process.env.AUDIT_SECRET ?? 'dev-audit-secret-change-me',
  pseudonymSecret: process.env.PSEUDONYM_SECRET ?? 'dev-pseudonym-secret-change-me',
  turnstile: {
    secretKey: process.env.TURNSTILE_SECRET_KEY ?? '1x0000000000000000000000000000000AA',
    // false só em testes de outros módulos; os testes do Turnstile ligam de volta
    enforce: (process.env.TURNSTILE_ENFORCE ?? '1') !== '0',
  },
  testMode: process.env.TEST_MODE === '1',
});
