import 'reflect-metadata';
import { PrismaClient } from '@prisma/client';
import { cfg } from '../config';
import { ClockService } from '../shared/clock.service';
import { SEED_PASSWORD, SEED_USERS, seedScenario } from './scenario';

/** npm run db:seed -w @leiloes/api (no Nest app: just prisma + the real clock). Safe to run twice: the second run writes nothing. */
async function main() {
  process.env.DATABASE_URL ??= cfg().databaseUrl;
  const prisma = new PrismaClient();
  try {
    const result = await seedScenario(prisma, new ClockService());
    console.log(result.skipped ? 'Scenario already present: nothing written.' : 'Scenario created.');
    console.log('Demo users (password: ' + SEED_PASSWORD + ')');
    for (const u of Object.values(SEED_USERS)) console.log(`  ${u.role.padEnd(10)} ${u.email}  (${u.displayName})`);
    console.log(`Receipt of the sold lot: /receipts/${result.receiptCode}`);
    console.log(`Lot with open bids (ends in ~3 h): /lots/${result.lotIds.liveWithBids}`);
    console.log(`Audit of the sold lot: /lots/${result.lotIds.ended}/audit`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
