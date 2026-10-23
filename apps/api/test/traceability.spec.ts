import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';
import { createTestApp } from './app';

/**
 * BR-QA-01 and hard rule 0.6: every business rule of docs/product/requirements.md (BR-*) is cited in production code (comment)
 * and in at least one automated test. Citations may be grouped: `BR-BID-05/07`, `BR-SEC-01..09`.
 */
const ROOT = path.resolve(__dirname, '..', '..', '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', 'test-results', 'playwright-report', '.git', 'videos']);
const SOURCE = /\.(ts|tsx|js|cjs|mjs|prisma|sql)$/;

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (SOURCE.test(name)) out.push(full);
  }
  return out;
}

const isTestFile = (file: string) => /\.(spec|test)\.tsx?$/.test(file) || /[\\/](__tests__|test|tests)[\\/]/.test(file);

/** Expands `BR-AREA-01/02`, `BR-AREA-01..05` into individual ids. */
export function citedIds(text: string): Set<string> {
  const ids = new Set<string>();
  for (const m of text.matchAll(/BR-([A-Z]+)-(\d{2})((?:\/\d{2}|\.\.\d{2})*)/g)) {
    const [, area, first, tail] = m;
    const pad = (n: number) => String(n).padStart(2, '0');
    ids.add(`BR-${area}-${first}`);
    let previous = Number(first);
    for (const t of tail.matchAll(/(\/|\.\.)(\d{2})/g)) {
      const next = Number(t[2]);
      if (t[1] === '..') for (let n = previous; n <= next; n++) ids.add(`BR-${area}-${pad(n)}`);
      else ids.add(`BR-${area}-${t[2]}`);
      previous = next;
    }
  }
  return ids;
}

describe('BR-QA-01: every business rule is cited in code and in a test', () => {
  const required = [...citedIds(readFileSync(path.join(ROOT, 'docs/product/requirements.md'), 'utf8'))].sort();
  const files = ['apps', 'packages', 'e2e'].flatMap((d) => walk(path.join(ROOT, d)));
  const inCode = new Set<string>();
  const inTests = new Set<string>();
  for (const file of files) {
    const rel = path.relative(ROOT, file);
    if (rel.startsWith('e2e') && !/^e2e[\\/]tests[\\/]/.test(rel)) continue; // e2e helpers do not count as code
    const ids = citedIds(readFileSync(file, 'utf8'));
    for (const id of ids) (isTestFile(rel) ? inTests : inCode).add(id);
  }

  it('finds the 99 rules of the requirements document', () => {
    expect(required).toHaveLength(99);
  });
  it('has no rule missing a citation in production code', () => {
    expect(required.filter((id) => !inCode.has(id))).toEqual([]);
  });
  it('has no rule missing a citation in a test', () => {
    expect(required.filter((id) => !inTests.has(id))).toEqual([]);
  });
});

describe('citedIds', () => {
  it('expands slash lists and ranges', () => {
    expect([...citedIds('BR-ZZ-05/07 and BR-YY-01..03 and BR-XX-01')].sort()).toEqual(['BR-XX-01', 'BR-YY-01', 'BR-YY-02', 'BR-YY-03', 'BR-ZZ-05', 'BR-ZZ-07']);
  });
});

describe('test tooling is wired as the quality rules require', () => {
  const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8');
  const json = (rel: string) => JSON.parse(read(rel)) as { scripts?: Record<string, string>; devDependencies?: Record<string, string> };

  it('BR-QA-02: web unit tests run with Vitest', () => {
    expect(json('apps/web/package.json').scripts?.test).toMatch(/vitest/);
  });
  it('BR-QA-03: API tests run with Jest and the SWC transformer', () => {
    expect(json('apps/api/package.json').scripts?.test).toMatch(/jest/);
    expect(read('apps/api/jest.config.js')).toContain('@swc/jest');
  });
  it('BR-QA-04 / BR-QA-05: the E2E suite is Playwright against the real API, web and database', () => {
    expect(json('e2e/package.json').scripts?.test).toMatch(/playwright/);
    const config = read('e2e/playwright.config.ts');
    expect(config).toMatch(/webServer/);
    expect(config).toContain('apps/api/dist/main.js');
  });
  it('BR-QA-11: one root command runs api, web and e2e; failures keep screenshot and trace', () => {
    const test = json('package.json').scripts?.test ?? '';
    expect(test).toContain('test:api');
    expect(test).toContain('test:web');
    expect(test).toContain('test:e2e');
    const config = read('e2e/playwright.config.ts');
    expect(config).toContain("trace: 'retain-on-failure'");
    expect(config).toContain("screenshot: 'only-on-failure'");
  });
  it('BR-QA-08: every suite starts from a known, isolated database', async () => {
    const a = await createTestApp();
    const b = await createTestApp();
    try {
      await a.prisma.user.create({ data: { email: 'only-in-a@test.com', passwordHash: 'x', displayName: 'A', roleId: (await a.prisma.role.findFirstOrThrow()).id } });
      expect(await a.prisma.user.count()).toBe(1);
      expect(await b.prisma.user.count()).toBe(0);
    } finally {
      await b.close();
      await a.close();
    }
  });
});
