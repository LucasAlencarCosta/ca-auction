import request from 'supertest';
import type { TestApp } from './app';

let n = 0;

/** Signs up and logs in; returns a supertest agent holding the session cookie. */
export async function signup(t: TestApp, role: 'bidder' | 'auctioneer' = 'bidder', over: { email?: string; displayName?: string } = {}) {
  const agent = request.agent(t.app.getHttpServer());
  const email = over.email ?? `user${++n}_${Date.now()}@test.com`;
  const res = await agent.post('/api/auth/register').send({ displayName: over.displayName ?? `User ${n}`, email, password: 'secure-pass-1', role }).expect(201);
  return { agent, user: res.body as { id: string; displayName: string; role: string; permissions: string[] }, email };
}
/** Credits balance straight in the database (test shortcut; bypasses the deposit rules). */
export async function fund(t: TestApp, userId: string, cents: number) {
  await t.prisma.wallet.upsert({ where: { userId }, update: { totalCents: { increment: cents } }, create: { userId, totalCents: cents } });
}
