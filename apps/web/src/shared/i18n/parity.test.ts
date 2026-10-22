import { describe, expect, it } from 'vitest';
import { ERRORS, SUPPORTED_LOCALES } from '@leiloes/shared';
import { localeFiles } from './resources';

type Json = Record<string, unknown>;

/** Plural suffixes differ per language (en: one/other, pt: one/many/other); compare the base key. */
const PLURAL = /_(zero|one|two|few|many|other)$/;

function flatten(obj: Json, prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(out, flatten(v as Json, key));
    else out[key] = v;
  }
  return out;
}
const base = (key: string) => key.replace(PLURAL, '');
const vars = (s: string) => [...s.matchAll(/\{\{\s*([\w.]+)/g)].map((m) => m[1]!).sort();

const namespaces = [...new Set(localeFiles.map((f) => f.ns))].sort();
const file = (ns: string, lng: string) => localeFiles.find((f) => f.ns === ns && f.lng === lng);
const keysOf = (ns: string, lng: string) => Object.keys(flatten((file(ns, lng)?.data ?? {}) as Json));

describe('i18n parity', () => {
  it('discovers common and every domain namespace', () => {
    expect(namespaces).toEqual(expect.arrayContaining(['common', 'auth', 'payments', 'catalog', 'auctions', 'audit', 'security']));
  });

  it.each(namespaces)('namespace "%s" exists in every supported language', (ns) => {
    for (const lng of SUPPORTED_LOCALES) expect(file(ns, lng), `${ns} is missing for ${lng}`).toBeDefined();
  });

  it('only contains supported language files', () => {
    for (const f of localeFiles) expect(SUPPORTED_LOCALES, f.path).toContain(f.lng);
  });

  it.each(namespaces)('namespace "%s": same keys in all languages', (ns) => {
    const sets = SUPPORTED_LOCALES.map((lng) => new Set(keysOf(ns, lng).map(base)));
    const all = new Set(sets.flatMap((s) => [...s]));
    const missing = SUPPORTED_LOCALES.flatMap((lng, i) => [...all].filter((k) => !sets[i]!.has(k)).map((k) => `${ns}:${k} missing in ${lng}`));
    expect(missing).toEqual([]);
  });

  it.each(namespaces)('namespace "%s": no empty values', (ns) => {
    const empty: string[] = [];
    for (const lng of SUPPORTED_LOCALES) {
      for (const [key, value] of Object.entries(flatten((file(ns, lng)?.data ?? {}) as Json))) {
        if (typeof value !== 'string' || value.trim() === '') empty.push(`${lng}/${ns}:${key}`);
      }
    }
    expect(empty).toEqual([]);
  });

  it.each(namespaces)('namespace "%s": interpolation variables match between languages', (ns) => {
    const [first, ...rest] = SUPPORTED_LOCALES;
    const reference = flatten((file(ns, first!)?.data ?? {}) as Json);
    const mismatches: string[] = [];
    for (const lng of rest) {
      const other = flatten((file(ns, lng)?.data ?? {}) as Json);
      for (const [key, value] of Object.entries(reference)) {
        if (typeof value === 'string' && typeof other[key] === 'string' && vars(value).join() !== vars(other[key] as string).join()) {
          mismatches.push(`${ns}:${key} (${first} vs ${lng})`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('has errors.<CODE> for EVERY code of @leiloes/shared in every language', () => {
    for (const lng of SUPPORTED_LOCALES) {
      const keys = new Set(keysOf('common', lng));
      const missing = Object.keys(ERRORS).filter((code) => !keys.has(`errors.${code}`));
      expect(missing, `common/${lng} lacks error codes`).toEqual([]);
    }
  });

  it('error messages use the same variables the API sends in `data`', () => {
    const flat = flatten((file('common', 'en')?.data ?? {}) as Json);
    expect(vars(String(flat['errors.BID_BELOW_MINIMUM']))).toContain('minNextBidCents');
    expect(vars(String(flat['errors.BID_INSUFFICIENT_BALANCE']))).toEqual(expect.arrayContaining(['availableCents', 'missingCents']));
    expect(vars(String(flat['errors.SEARCH_RATE_LIMITED']))).toContain('retryAfterSec');
  });
});
