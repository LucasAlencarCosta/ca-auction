import { createTestApp } from '../../../test/app';
import { signup } from '../../../test/helpers';

describe('F01 auth + RBAC', () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => { await t.close(); });

  it('cadastra licitante e leiloeiro com permissões do papel (UC01, RN-PRM)', async () => {
    const b = await signup(t, 'licitante');
    expect(b.user.permissions).toEqual(expect.arrayContaining(['lance.dar', 'carteira.ver']));
    expect(b.user.permissions).not.toContain('lote.criar');
    const s = await signup(t, 'leiloeiro');
    expect(s.user.permissions).toEqual(expect.arrayContaining(['lote.criar', 'lote.cancelar']));
    expect(s.user.permissions).not.toContain('lance.dar');
  });
  it('recusa e-mail repetido, senha curta e papel inexistente (UC01)', async () => {
    const a = await signup(t, 'licitante', { email: 'dup@teste.com' });
    const r = await t.http().post('/api/auth/register').send({ displayName: 'X Y', email: 'dup@teste.com', password: 'senha-segura-1', role: 'licitante' }).expect(409);
    expect(r.body.code).toBe('EMAIL_JA_CADASTRADO');
    const c = await t.http().post('/api/auth/register').send({ displayName: 'X Y', email: 'c@teste.com', password: '123', role: 'licitante' }).expect(400);
    expect(c.body.code).toBe('DADOS_INVALIDOS');
    await t.http().post('/api/auth/register').send({ displayName: 'X Y', email: 'd@teste.com', password: 'senha-segura-1', role: 'admin' }).expect(400);
    expect(a.user.role).toBe('licitante');
  });
  it('login com credenciais erradas usa mensagem única; sessão persiste (UC02)', async () => {
    const { agent, email } = await signup(t, 'licitante');
    const bad = await t.http().post('/api/auth/login').send({ email, password: 'errada-123' }).expect(401);
    expect(bad.body.code).toBe('CREDENCIAIS_INVALIDAS');
    const me = await agent.get('/api/auth/me').expect(200);
    expect(me.body.user.permissions).toContain('lance.dar');
    await agent.post('/api/auth/logout').expect(204);
    const anon = await agent.get('/api/auth/me').expect(200);
    expect(anon.body.user).toBeNull();
  });
  it('papéis do cadastro público', async () => {
    const r = await t.http().get('/api/auth/roles').expect(200);
    expect(r.body.roles.map((x: any) => x.name).sort()).toEqual(['leiloeiro', 'licitante']);
  });
});
