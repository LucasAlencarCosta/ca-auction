import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { LoginInput, PublicUser, RegisterInput, SESSION_COOKIE } from '@leiloes/shared';
import { AppError } from '../../../shared/app-error';
import { AuthUser } from '../../../shared/auth.decorators';
import { PrismaService } from '../../../shared/prisma.service';
import { cfg } from '../../../config';
import { RbacService } from './rbac.service';

const SESSION_TTL_S = 7 * 24 * 3600;

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private rbac: RbacService) {}

  private toPublic(u: AuthUser): PublicUser { return { id: u.id, displayName: u.displayName, role: u.role, permissions: u.permissions }; }

  /** BR-USER-02: name, e-mail, password and a public role; one e-mail = one account = one role. */
  async register(input: RegisterInput, res: Response): Promise<PublicUser> {
    const role = await this.prisma.role.findUnique({ where: { name: input.role } });
    // BR-RBAC-04: only roles open for public sign-up
    if (!role || !role.publicSignup) throw new AppError('VALIDATION_FAILED', { fields: [{ field: 'role', message: 'Role not available for sign-up.' }] });
    if (await this.prisma.user.findUnique({ where: { email: input.email } })) throw new AppError('EMAIL_ALREADY_REGISTERED');
    const user = await this.prisma.user.create({
      data: { email: input.email, displayName: input.displayName, passwordHash: await bcrypt.hash(input.password, 10), roleId: role.id, wallet: { create: {} } },
    });
    return this.startSession(user.id, res);
  }

  async login(input: LoginInput, res: Response): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    // single message: never reveals which field is wrong
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw new AppError('INVALID_CREDENTIALS');
    return this.startSession(user.id, res);
  }

  logout(res: Response) { res.clearCookie(SESSION_COOKIE, { path: '/' }); }

  private async startSession(userId: string, res: Response): Promise<PublicUser> {
    const token = jwt.sign({ sub: userId }, cfg().jwtSecret, { expiresIn: SESSION_TTL_S });
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === '1', maxAge: SESSION_TTL_S * 1000, path: '/' });
    return this.toPublic((await this.userFromId(userId))!);
  }

  /** Loads user + role + permissions from the id (used by the guard and the socket handshake). */
  async userFromId(id: string): Promise<AuthUser | null> {
    const u = await this.prisma.user.findUnique({ where: { id }, include: { role: true } });
    if (!u) return null;
    return { id: u.id, email: u.email, displayName: u.displayName, role: u.role.name, permissions: await this.rbac.permissionsOfRole(u.roleId) };
  }

  /** Validates the session cookie; null when missing/invalid/expired. Also used by the socket handshake. */
  async userFromToken(token: string | undefined): Promise<AuthUser | null> {
    if (!token) return null;
    try {
      const p = jwt.verify(token, cfg().jwtSecret) as { sub: string };
      return await this.userFromId(p.sub);
    } catch { return null; }
  }
}
