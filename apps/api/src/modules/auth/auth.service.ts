import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { LoginInput, PublicUser, RegisterInput, SESSION_COOKIE } from '@leiloes/shared';
import { AppError } from '../../common/app-error';
import { AuthUser } from '../../common/auth.decorators';
import { PrismaService } from '../../common/prisma.service';
import { cfg } from '../../config';
import { RbacService } from '../rbac/rbac.service';

const SESSION_TTL_S = 7 * 24 * 3600;

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private rbac: RbacService) {}

  private toPublic(u: AuthUser): PublicUser { return { id: u.id, displayName: u.displayName, role: u.role, permissions: u.permissions }; }

  async register(input: RegisterInput, res: Response): Promise<PublicUser> {
    const role = await this.prisma.role.findUnique({ where: { name: input.role } });
    // RN-PRM-04: só papéis liberados para cadastro público
    if (!role || !role.publicSignup) throw new AppError('DADOS_INVALIDOS', { fields: [{ field: 'role', message: 'Papel não disponível para cadastro.' }] });
    if (await this.prisma.user.findUnique({ where: { email: input.email } })) throw new AppError('EMAIL_JA_CADASTRADO');
    const user = await this.prisma.user.create({
      data: { email: input.email, displayName: input.displayName, passwordHash: await bcrypt.hash(input.password, 10), roleId: role.id, wallet: { create: {} } },
    });
    return this.startSession(user.id, res);
  }

  async login(input: LoginInput, res: Response): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    // mensagem única: não revela qual campo está errado (spec, tela de login)
    if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) throw new AppError('CREDENCIAIS_INVALIDAS');
    return this.startSession(user.id, res);
  }

  logout(res: Response) { res.clearCookie(SESSION_COOKIE, { path: '/' }); }

  private async startSession(userId: string, res: Response): Promise<PublicUser> {
    const token = jwt.sign({ sub: userId }, cfg().jwtSecret, { expiresIn: SESSION_TTL_S });
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE === '1', maxAge: SESSION_TTL_S * 1000, path: '/' });
    return this.toPublic((await this.userFromId(userId))!);
  }

  /** Carrega usuário + papel + permissões a partir do id (usado pelo guard e pelo socket). */
  async userFromId(id: string): Promise<AuthUser | null> {
    const u = await this.prisma.user.findUnique({ where: { id }, include: { role: true } });
    if (!u) return null;
    return { id: u.id, email: u.email, displayName: u.displayName, role: u.role.name, permissions: await this.rbac.permissionsOfRole(u.roleId) };
  }

  /** Valida o cookie de sessão; null se ausente/inválido/expirado. Usado também no handshake do socket. */
  async userFromToken(token: string | undefined): Promise<AuthUser | null> {
    if (!token) return null;
    try {
      const p = jwt.verify(token, cfg().jwtSecret) as { sub: string };
      return await this.userFromId(p.sub);
    } catch { return null; }
  }
}
