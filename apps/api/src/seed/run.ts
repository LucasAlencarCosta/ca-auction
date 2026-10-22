import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../shared/prisma.service';
import { ClockService } from '../shared/clock.service';
import { seedScenario } from './scenario';

/** npm run db:seed -w @leiloes/api */
async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  await seedScenario(app.get(PrismaService), app.get(ClockService));
  await app.close();
}
main().then(() => console.log('seed ok'));
