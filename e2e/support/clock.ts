import { API_URL } from './env';

/** Controls the server clock through /api/test/clock (BR-QA-06): tests never wait real time. The clock is GLOBAL to the API process. */
export class ClockControl {
  constructor(private baseUrl: string = API_URL) {}

  private async post<T>(path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.baseUrl + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    if (!res.ok) throw new Error(`POST ${path} -> ${res.status} ${await res.text()}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  /** Current server time (does not change anything). */
  async now(): Promise<Date> { return new Date((await this.post<{ serverNow: string }>('/api/test/clock', {})).serverNow); }
  /** Pins the clock to `date` (it keeps ticking from there). */
  async setNow(date: Date | string): Promise<Date> {
    const iso = typeof date === 'string' ? date : date.toISOString();
    return new Date((await this.post<{ serverNow: string }>('/api/test/clock', { now: iso })).serverNow);
  }
  /** Moves the clock forward (or back, if negative) by `ms`. */
  async advance(ms: number): Promise<Date> { return new Date((await this.post<{ serverNow: string }>('/api/test/clock', { advanceMs: Math.round(ms) })).serverNow); }
  /** Moves the clock to `date`, preserving continuity (alias of setNow). */
  advanceTo(date: Date | string): Promise<Date> { return this.setNow(date); }
  /** Back to real time. */
  async reset(): Promise<Date> { return new Date((await this.post<{ serverNow: string }>('/api/test/clock', { reset: true })).serverNow); }
  /** Closes the lots that are due right now; resolves with how many were closed. */
  async runCloser(): Promise<number> { return (await this.post<{ closed: number }>('/api/test/run-closer')).closed; }
  /** Wipes the database and reseeds the base scenario. DANGEROUS in parallel tests: only global setup and the demo project call it. */
  async resetAll(): Promise<void> { await this.post('/api/test/reset'); }
}
