import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'crypto';

const BASE = process.env.TEST_DB_ADMIN_URL ?? 'postgresql://lucascosta@localhost:5432';
/**
 * Cria um banco isolado a partir do template migrado (leiloes_template) para cada suíte.
 * Se o template estiver desatualizado: `npm run db:template -w @leiloes/api`.
 */
export async function createTestDb() {
  const name = `leiloes_t_${randomBytes(5).toString('hex')}`;
  const admin = new PrismaClient({ datasources: { db: { url: `${BASE}/postgres` } } });
  await admin.$executeRawUnsafe(`CREATE DATABASE "${name}" TEMPLATE leiloes_template`);
  await admin.$disconnect();
  return {
    url: `${BASE}/${name}`,
    async drop() {
      const a = new PrismaClient({ datasources: { db: { url: `${BASE}/postgres` } } });
      await a.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await a.$disconnect();
    },
  };
}
