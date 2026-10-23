import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { LoginInput, PublicUser, RegisterInput, loginSchema, registerSchema } from '@leiloes/shared';
import { AuthUser, CurrentUser } from '../../../shared/auth.decorators';
import { ZodPipe } from '../../../shared/zod.pipe';
import { AuthService } from '../application/auth.service';
import { RbacService } from '../application/rbac.service';

/** BR-USER-04: there is no password recovery route on purpose (sign-up, login, logout, me and the public role list only). */
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private rbac: RbacService) {}

  @Post('register') async register(@Body(new ZodPipe(registerSchema)) body: RegisterInput, @Res({ passthrough: true }) res: Response): Promise<PublicUser> {
    res.status(201);
    return this.auth.register(body, res);
  }
  @Post('login') @HttpCode(200) login(@Body(new ZodPipe(loginSchema)) body: LoginInput, @Res({ passthrough: true }) res: Response) { return this.auth.login(body, res); }
  @Post('logout') @HttpCode(204) logout(@Res({ passthrough: true }) res: Response) { this.auth.logout(res); }
  @Get('me') me(@CurrentUser() user: AuthUser | null): { user: PublicUser | null } {
    return { user: user ? { id: user.id, displayName: user.displayName, role: user.role, permissions: user.permissions } : null };
  }
  @Get('roles') async roles() { return { roles: await this.rbac.publicRoles() }; }
}
