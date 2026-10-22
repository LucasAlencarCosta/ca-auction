import { Injectable } from '@nestjs/common';

/**
 * The single clock of the system (BR-TIME-04, BR-QA-06). In production it returns real time.
 * In test mode (TEST_MODE=1) the testing domain can set/advance it.
 * NEVER use `new Date()` / `Date.now()` in business logic: use `clock.now()`.
 */
@Injectable()
export class ClockService {
  private offsetMs = 0;
  now(): Date { return new Date(Date.now() + this.offsetMs); }
  advance(ms: number) { this.offsetMs += ms; }
  setNow(d: Date) { this.offsetMs = d.getTime() - Date.now(); }
  reset() { this.offsetMs = 0; }
}
