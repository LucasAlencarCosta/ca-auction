import { Injectable } from '@nestjs/common';

/**
 * Único relógio do sistema (RN-TMP-04, RN-QLD-06). Em produção devolve a hora real.
 * No modo de teste (TEST_MODE=1) o TestSupportModule pode fixar/avançar o tempo.
 * NUNCA use `new Date()` / `Date.now()` em regra de negócio: use `clock.now()`.
 */
@Injectable()
export class ClockService {
  private offsetMs = 0;
  now(): Date { return new Date(Date.now() + this.offsetMs); }
  advance(ms: number) { this.offsetMs += ms; }
  setNow(d: Date) { this.offsetMs = d.getTime() - Date.now(); }
  reset() { this.offsetMs = 0; }
}
