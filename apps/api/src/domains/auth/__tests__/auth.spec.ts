import { createTestApp, TestApp } from '../../../../test/app';
import { signup } from '../../../../test/helpers';

describe('auth domain: sign-up, login and RBAC', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });

  it('signs up a bidder and an auctioneer with the role permissions', async () => {
    const b = await signup(t, 'bidder');
    expect(b.user.permissions).toEqual(expect.arrayContaining(['bid.place', 'wallet.view']));
    expect(b.user.permissions).not.toContain('lot.create');
    const s = await signup(t, 'auctioneer');
    expect(s.user.permissions).toEqual(expect.arrayContaining(['lot.create', 'lot.cancel']));
    expect(s.user.permissions).not.toContain('bid.place');
  });
  it('rejects duplicate email, short password and unknown role', async () => {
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
