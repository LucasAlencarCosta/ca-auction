import { Module } from '@nestjs/common';
import { TestingService } from './application/testing.service';
import { TestModeGuard } from './presentation/test-mode.guard';
import { TestingController } from './presentation/testing.controller';

/**
 * Testing domain (F12): /api/test/* helpers. Every route answers 404 unless TEST_MODE=1 (TestModeGuard).
 * Exposes no provider to the rest of the app.
 * BR-QA-04/05: the Playwright suite drives the real API, web and PostgreSQL; only the clock and the external catalog are simulated here.
 */
@Module({ controllers: [TestingController], providers: [TestingService, TestModeGuard] })
export class TestingModule {}
