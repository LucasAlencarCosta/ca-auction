import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Cross-process reader/writer lock for the GLOBAL server state (clock, catalog mode).
 *  - every test holds a shared lock (they run in parallel);
 *  - a test that touches the clock or the catalog mode takes the exclusive lock: it waits for running tests to
 *    finish, blocks new ones, and restores the state before releasing.
 * State lives in a temp dir shared by all Playwright workers; global setup resets it.
 */
const DIR = path.join(os.tmpdir(), `leiloes-e2e-gate${process.env.E2E_DB_NAME ? '-' + process.env.E2E_DB_NAME : ''}`);
const STATE = path.join(DIR, 'state.json');
const MUTEX = path.join(DIR, 'mutex');
interface State { readers: number; writer: boolean }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function withMutex<T>(fn: () => T): Promise<T> {
  fs.mkdirSync(DIR, { recursive: true });
  for (;;) {
    try { fs.mkdirSync(MUTEX); break; } catch (e: any) {
      if (e.code !== 'EEXIST') throw e;
      try { if (Date.now() - fs.statSync(MUTEX).mtimeMs > 5_000) fs.rmdirSync(MUTEX); } catch { /* raced */ }
      await sleep(10 + Math.random() * 20);
    }
  }
  try { return fn(); } finally { try { fs.rmdirSync(MUTEX); } catch { /* already gone */ } }
}
const read = (): State => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return { readers: 0, writer: false }; } };
const write = (s: State) => fs.writeFileSync(STATE, JSON.stringify(s));

export function resetGate() {
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(DIR, { recursive: true });
  write({ readers: 0, writer: false });
}

async function until(label: string, attempt: () => boolean, timeoutMs: number) {
  const start = Date.now();
  while (!(await withMutex(attempt))) {
    if (Date.now() - start > timeoutMs) throw new Error(`E2E gate: timed out waiting for ${label} (stale lock? delete ${DIR})`);
    await sleep(50);
  }
}

/** Per-test handle: starts shared, can be upgraded once to exclusive. */
export class Gate {
  private mode: 'none' | 'shared' | 'exclusive' = 'none';

  async shared(timeoutMs = 900_000) {
    if (this.mode !== 'none') return;
    await until('the shared lock', () => { const s = read(); if (s.writer) return false; s.readers++; write(s); return true; }, timeoutMs);
    this.mode = 'shared';
  }

  /** Waits until no other test runs; idempotent. Call before touching the clock or the catalog mode. */
  async exclusive(timeoutMs = 900_000) {
    if (this.mode === 'exclusive') return;
    if (this.mode === 'shared') await this.release();
    // 1) claim the writer flag (blocks new readers)  2) wait for the running readers to drain
    await until('the writer flag', () => { const s = read(); if (s.writer) return false; s.writer = true; write(s); return true; }, timeoutMs);
    await until('running tests to finish', () => read().readers === 0, timeoutMs);
    this.mode = 'exclusive';
  }

  async release() {
    const mode = this.mode;
    this.mode = 'none';
    if (mode === 'none') return;
    await withMutex(() => {
      const s = read();
      if (mode === 'shared') s.readers = Math.max(0, s.readers - 1);
      else s.writer = false;
      write(s);
    });
  }

  get isExclusive() { return this.mode === 'exclusive'; }
}
