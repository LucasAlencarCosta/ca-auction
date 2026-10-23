import bcrypt from 'bcryptjs';
import request from 'supertest';
import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';

describe('auth domain: sign-up, login and RBAC', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });

  it('BR-USER-01 / BR-RBAC-02 / BR-RBAC-05: signs up a bidder and an auctioneer with the role permissions', async () => {
    const b = await signup(t, 'bidder');
    expect(b.user.permissions).toEqual(expect.arrayContaining(['bid.place', 'wallet.view']));
    expect(b.user.permissions).not.toContain('lot.create');
    const s = await signup(t, 'auctioneer');
    expect(s.user.permissions).toEqual(expect.arrayContaining(['lot.create', 'lot.cancel']));
    expect(s.user.permissions).not.toContain('bid.place');
  });
  it('BR-USER-02: rejects duplicate email, short password and unknown role', async () => {
    await signup(t, 'bidder', { email: 'dup@test.com' });
    const r = await t.http().post('/api/auth/register').send({ displayName: 'X Y', email: 'dup@test.com', password: 'secure-pass-1', role: 'bidder' }).expect(409);
    expect(r.body.code).toBe('EMAIL_ALREADY_REGISTERED');
    const c = await t.http().post('/api/auth/register').send({ displayName: 'X Y', email: 'c@test.com', password: '123', role: 'bidder' }).expect(400);
    expect(c.body.code).toBe('VALIDATION_FAILED');
    await t.http().post('/api/auth/register').send({ displayName: 'X Y', email: 'd@test.com', password: 'secure-pass-1', role: 'admin' }).expect(400);
  });
  it('uses a single message for wrong credentials and keeps the session', async () => {
    const { agent, email } = await signup(t, 'bidder');
    const bad = await t.http().post('/api/auth/login').send({ email, password: 'wrong-pass-1' }).expect(401);
    expect(bad.body.code).toBe('INVALID_CREDENTIALS');
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.permissions).toContain('bid.place');
    await agent.post('/api/auth/logout').expect(204);
    expect((await agent.get('/api/auth/me').expect(200)).body.user).toBeNull();
  });
  it('lists the roles open for public sign-up', async () => {
    const r = await t.http().get('/api/auth/roles').expect(200);
    expect(r.body.roles.map((x: any) => x.name).sort()).toEqual(['auctioneer', 'bidder']);
  });
});

// BR-RBAC-03/04: roles and permissions are data. A role created purely as database rows works without code changes.
describe('auth domain: RBAC extensible by data only (BR-RBAC-03, BR-RBAC-04, BR-RBAC-01)', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });

  async function createRole(name: string, permissionKeys: string[], publicSignup = false) {
    const role = await t.prisma.role.create({ data: { name, publicSignup } });
    for (const key of permissionKeys) {
      const permission = await t.prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
      await t.prisma.rolePermission.create({ data: { roleId: role.id, permissionId: permission.id } });
    }
    return role;
  }
  async function login(email: string, password = 'secure-pass-1') {
    const agent = request.agent(t.app.getHttpServer());
    await agent.post('/api/auth/login').send({ email, password }).expect(200);
    return agent;
  }
  async function userWithRole(roleId: string, email: string) {
    const passwordHash = await bcrypt.hash('secure-pass-1', 4);
    return t.prisma.user.create({ data: { email, passwordHash, displayName: 'Moderator Mo', roleId } });
  }

  it('BR-RBAC-08 / BR-USER-04: no admin, role-management or password-recovery route exists (only GET /auth/roles lists roles)', () => {
    const router = (t.app.getHttpAdapter().getInstance() as { _router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } })._router;
    const routes = router.stack.filter((l) => l.route).map((l) => Object.keys(l.route!.methods).map((m) => `${m.toUpperCase()} ${l.route!.path}`)).flat();
    expect(routes).toContain('GET /api/auth/roles');
    const sensitive = routes.filter((r) => /role|permission|admin|password|forgot|reset-password|recover/i.test(r));
    expect(sensitive).toEqual(['GET /api/auth/roles']);
    expect(routes.filter((r) => /^(PUT|PATCH|DELETE) /.test(r))).toEqual([]);
  });

  it('BR-RBAC-03: a role and its permissions created only as rows appear on /auth/me and are enforced by the guard', async () => {
    const role = await createRole('moderator', ['wallet.view', 'lot.view_own']);
    await userWithRole(role.id, 'moderator@test.com');
    const agent = await login('moderator@test.com');

    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.role).toBe('moderator');
    expect([...me.body.user.permissions].sort()).toEqual(['lot.view_own', 'wallet.view']);

    await agent.get('/api/wallet').expect(200);
    await agent.get('/api/lots/mine').expect(200);
    const deposit = await agent.post('/api/wallet/deposit').send({ amountCents: 1000 }).expect(403);
    expect(deposit.body).toMatchObject({ code: 'FORBIDDEN', data: { permission: 'wallet.deposit' } }); // BR-RBAC-07
    await agent.get('/api/catalog/search?q=bolt').expect(403);
  });

  it('BR-RBAC-03: granting a permission to an existing role takes effect on the next request, without a new login', async () => {
    const role = await createRole('viewer-only', []);
    await userWithRole(role.id, 'viewer-only@test.com');
    const agent = await login('viewer-only@test.com');
    await agent.get('/api/wallet').expect(403);

    const permission = await t.prisma.permission.findUniqueOrThrow({ where: { key: 'wallet.view' } });
    await t.prisma.rolePermission.create({ data: { roleId: role.id, permissionId: permission.id } });
    await agent.get('/api/wallet').expect(200);
    expect((await agent.get('/api/auth/me').expect(200)).body.user.permissions).toContain('wallet.view');
  });

  it('BR-RBAC-03: a brand-new permission (a row) linked to an existing role shows up in the user permissions', async () => {
    const role = await t.prisma.role.findUniqueOrThrow({ where: { name: 'bidder' } });
    const permission = await t.prisma.permission.create({ data: { key: 'report.view' } });
    await t.prisma.rolePermission.create({ data: { roleId: role.id, permissionId: permission.id } });
    const { agent } = await signup(t, 'bidder');
    expect((await agent.get('/api/auth/me').expect(200)).body.user.permissions).toContain('report.view');
  });

  it('BR-RBAC-04: a role with publicSignup=false is hidden from /auth/roles and rejected at sign-up; true makes it available', async () => {
    await createRole('internal', ['wallet.view'], false);
    const listed = async () => (await t.http().get('/api/auth/roles').expect(200)).body.roles.map((r: { name: string }) => r.name);
    expect(await listed()).not.toContain('internal');
    const body = { displayName: 'In Ternal', email: 'internal@test.com', password: 'secure-pass-1', role: 'internal' };
    const refused = await t.http().post('/api/auth/register').send(body).expect(400);
    expect(refused.body.code).toBe('VALIDATION_FAILED');
    expect(await t.prisma.user.findUnique({ where: { email: 'internal@test.com' } })).toBeNull();

    await t.prisma.role.update({ where: { name: 'internal' }, data: { publicSignup: true } });
    expect(await listed()).toContain('internal');
    const created = await t.http().post('/api/auth/register').send(body).expect(201);
    expect(created.body.permissions).toEqual(['wallet.view']);
  });
});
