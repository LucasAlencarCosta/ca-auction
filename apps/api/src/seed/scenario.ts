import type { PrismaClient } from '@prisma/client';
import type { ClockService } from '../common/clock.service';

/**
 * Cenário de dados de teste (F11): 1 leiloeiro, 2 licitantes com saldo, lote ao vivo com lances, agendado,
 * encerrado com arremate e comprovante, encerrado sem lances. Horários relativos a `clock.now()`.
 * Stub na base; o agente de entrega (F11) implementa. Usado por /api/test/reset e `npm run db:seed`.
 */
export async function seedScenario(_prisma: PrismaClient, _clock: ClockService): Promise<void> {
  /* implementado em F11 */
}
