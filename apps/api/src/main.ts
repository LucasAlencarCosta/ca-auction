import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './shared/exception.filter';
import { cfg } from './config';

export async function createApp() {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalFilters(new AllExceptionsFilter());
  return app;
}
async function bootstrap() {
  const app = await createApp();
  await app.listen(cfg().port);
  console.log(`API on http://localhost:${cfg().port}/api`);
}
if (require.main === module) bootstrap();
