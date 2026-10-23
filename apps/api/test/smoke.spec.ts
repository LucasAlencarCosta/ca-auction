import { createTestApp, TestApp } from './app';

describe('API skeleton', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });
  it('GET /api/time returns the server clock', async () => {
    const r = await t.http().get('/api/time').expect(200);
    expect(new Date(r.body.serverNow).getTime()).toBeGreaterThan(0);
  });
  it('BR-RBAC-02: seeds the initial roles on boot', async () => {
    expect(await t.prisma.role.count()).toBe(2);
  });
});
