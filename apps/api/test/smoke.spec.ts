import { createTestApp } from './app';

describe('esqueleto da API', () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });
  it('GET /api/time devolve o relógio do servidor', async () => {
    const r = await t.http().get('/api/time').expect(200);
    expect(new Date(r.body.serverNow).getTime()).toBeGreaterThan(0);
  });
  it('banco isolado migrado', async () => {
    expect(await t.prisma.role.count()).toBe(2); // papéis semeados na subida (RbacService)
  });
});
