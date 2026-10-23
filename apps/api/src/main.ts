import 'reflect-metadata';
import { existsSync } from 'fs';
import path from 'path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './shared/exception.filter';
import { ClockService } from './shared/clock.service';
import { PrismaService } from './shared/prisma.service';
import { seedScenario } from './seed/scenario';
import { assertSafeConfig, cfg } from './config';

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn', 'log'] });
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalFilters(new AllExceptionsFilter());
  return app;
}

/** Built web app: WEB_DIST, or apps/web/dist next to the API (works from src/ and from dist/). */
export const webDistDir = () => path.resolve(process.env.WEB_DIST || path.join(__dirname, '..', '..', 'web', 'dist'));

/**
 * Serves the built web app from the same process (single-container deploy): static files plus an SPA fallback to
 * index.html for GET routes that are not /api or /socket.io. Does nothing when the build is not there.
 * Only called by bootstrap(), so tests that use createApp() are unaffected.
 */
export function serveWebApp(app: NestExpressApplication, dir = webDistDir()): boolean {
  const indexFile = path.join(dir, 'index.html');
  if (!existsSync(indexFile)) return false;
  app.useStaticAssets(dir, {
    index: false,
    // Vite fingerprints everything under /assets: cache it forever. index.html must always be revalidated.
    setHeaders: (res, filePath) => {
      res.setHeader('Cache-Control', filePath.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isApiOrSocket = req.path === '/api' || req.path.startsWith('/api/') || req.path.startsWith('/socket.io') || req.path.startsWith('/assets/');
    if (req.method !== 'GET' || isApiOrSocket) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
  });
  return true;
}

async function bootstrap() {
  assertSafeConfig(); // production safety (G9): refuse TEST_MODE, default secrets and TURNSTILE_ENFORCE=0
  const app = await createApp();
  app.enableShutdownHooks();
  if (serveWebApp(app)) console.log(`Serving the web app from ${webDistDir()}`);
  // SEED_ON_BOOT=1: load the demo scenario once, only on an empty database (seedScenario writes nothing when it already exists).
  if (process.env.SEED_ON_BOOT === '1') {
    await app.init();
    try {
      const result = await seedScenario(app.get(PrismaService), app.get(ClockService));
      console.log(result.skipped ? 'Seed: demo scenario already present.' : 'Seed: demo scenario created.');
    } catch (e) {
      console.error('Seed failed (the app keeps running):', e);
    }
  }
  await app.listen(cfg().port);
  console.log(`API on http://localhost:${cfg().port}/api`);
}
if (require.main === module) bootstrap();
