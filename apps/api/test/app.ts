import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/exception.filter';
import { PrismaService } from '../src/shared/prisma.service';
import { ClockService } from '../src/shared/clock.service';
import { createTestDb } from './db';

/** Full Nest app on an isolated database. Usage: const t = await createTestApp(); ... await t.close(); */
export async function createTestApp(env: Record<string, string> = {}) {
  const db = await createTestDb();
  process.env.DATABASE_URL = db.url;
  Object.assign(process.env, env);
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app: INestApplication = mod.createNestApplication();
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return {
    app,
    http: () => request(app.getHttpServer()),
    agent: () => request.agent(app.getHttpServer()),
    prisma: app.get(PrismaService),
    clock: app.get(ClockService),
    async close() { await app.close(); await db.drop(); },
  };
}
export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
