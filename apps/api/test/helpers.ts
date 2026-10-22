import request from 'supertest';
import type { createTestApp } from './app';

type T = Awaited<ReturnType<typeof createTestApp>>;
let n = 0;

/** Cadastra e já loga; devolve um supertest agent com o cookie de sessão. */
export async function signup(t: T, role: 'licitante' | 'leiloeiro' = 'licitante', over: { email?: string; displayName?: string } = {}) {
  const agent = request.agent(t.app.getHttpServer());
  const email = over.email ?? `user${++n}_${Date.now()}@teste.com`;
  const res = await agent.post('/api/auth/register').send({ displayName: over.displayName ?? `Usuário ${n}`, email, password: 'senha-segura-1', role }).expect(201);
  return { agent, user: res.body as { id: string; displayName: string; role: string; permissions: string[] }, email };
}
/** Credita saldo direto no banco (atalho para testes; não passa pela regra de depósito). */
export async function fund(t: T, userId: string, cents: number) {
  await t.prisma.wallet.upsert({ where: { userId }, update: { totalCents: { increment: cents } }, create: { userId, totalCents: cents } });
}
