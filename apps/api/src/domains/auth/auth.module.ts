import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthService } from './application/auth.service';
import { RbacService } from './application/rbac.service';
import { AuthController } from './presentation/auth.controller';
import { AuthGuard } from './presentation/auth.guard';

/** Auth domain: sign-up, login, session, RBAC (roles/permissions as data) and the global AuthGuard. */
@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, RbacService, { provide: APP_GUARD, useClass: AuthGuard }],
  exports: [AuthService, RbacService],
})
export class AuthModule {}
