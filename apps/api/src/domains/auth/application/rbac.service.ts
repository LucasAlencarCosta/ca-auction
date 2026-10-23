import { Injectable, OnModuleInit } from '@nestjs/common';
import { DEFAULT_ROLES, PERMISSIONS } from '@leiloes/shared';
import { PrismaService } from '../../../shared/prisma.service';

/**
 * BR-RBAC-03: roles and permissions are DATA. New roles/permissions = new rows, read from the database on every request
 * (see docs/engineering/rbac.md).
 * BR-RBAC-08: they are created by seed data or a script/SQL; there is deliberately no admin route or screen for them.
 */
@Injectable()
export class RbacService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  async onModuleInit() { await this.ensureBaseData(); }

  /** Idempotent: guarantees the initial permissions and roles (never removes what someone created). */
  async ensureBaseData() {
    for (const key of Object.values(PERMISSIONS)) {
      await this.prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
    }
    for (const r of DEFAULT_ROLES) {
      const role = await this.prisma.role.upsert({ where: { name: r.name }, update: {}, create: { name: r.name, publicSignup: r.publicSignup } });
      for (const key of r.permissions) {
        const perm = await this.prisma.permission.findUniqueOrThrow({ where: { key } });
        await this.prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
          update: {},
          create: { roleId: role.id, permissionId: perm.id },
        });
      }
    }
  }

  async permissionsOfRole(roleId: string): Promise<string[]> {
    const rows = await this.prisma.rolePermission.findMany({ where: { roleId }, include: { permission: true } });
    return rows.map((r) => r.permission.key);
  }

  publicRoles() { return this.prisma.role.findMany({ where: { publicSignup: true }, select: { name: true }, orderBy: { name: 'asc' } }); }
}
