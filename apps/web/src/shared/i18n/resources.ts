import { SUPPORTED_LOCALES, type Locale } from '@leiloes/shared';

type Json = Record<string, unknown>;
export interface LocaleFile {
  ns: string;
  lng: Locale;
  path: string;
  data: Json;
}

/**
 * Every locale file is discovered automatically:
 *  - src/shared/i18n/locales/<lng>/common.json         -> namespace "common"
 *  - src/domains/<domain>/i18n/<lng>.json              -> namespace "<domain>"
 * Adding a domain or a language file needs no registration.
 */
const common = import.meta.glob<{ default: Json }>('./locales/*/common.json', { eager: true });
const domains = import.meta.glob<{ default: Json }>('../../domains/*/i18n/*.json', { eager: true });

function collect(): LocaleFile[] {
  const files: LocaleFile[] = [];
  for (const [path, mod] of Object.entries(common)) {
    const m = path.match(/locales\/([^/]+)\/common\.json$/);
    if (m) files.push({ ns: 'common', lng: m[1] as Locale, path, data: mod.default });
  }
  for (const [path, mod] of Object.entries(domains)) {
    const m = path.match(/domains\/([^/]+)\/i18n\/([^/]+)\.json$/);
    if (m) files.push({ ns: m[1]!, lng: m[2] as Locale, path, data: mod.default });
  }
  return files;
}

export const localeFiles: LocaleFile[] = collect();

export const namespaces: string[] = [...new Set(localeFiles.map((f) => f.ns))].sort();

export const resources: Record<string, Record<string, Json>> = {};
for (const lng of SUPPORTED_LOCALES) resources[lng] = {};
for (const f of localeFiles) {
  (resources[f.lng] ??= {})[f.ns] = f.data;
}
