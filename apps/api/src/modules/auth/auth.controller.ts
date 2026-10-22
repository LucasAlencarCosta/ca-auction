import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { LoginInput, PublicUser, RegisterInput, loginSchema, registerSchema } from '@leiloes/shared';
import { AuthUser, CurrentUser } from '../../common/auth.decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { RbacService } from '../rbac/rbac.service';
import { AuthService } from './auth.service';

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
