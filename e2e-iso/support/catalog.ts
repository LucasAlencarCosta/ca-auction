import { API_URL } from './env';

export type CatalogMode = 'normal' | 'down' | 'rate_limited' | 'no_image' | 'no_title';

/** Simulates the external catalog API (BR-QA-07) through POST /api/test/catalog. The mode is GLOBAL to the API process. */
export class CatalogControl {
  constructor(private baseUrl: string = API_URL) {}

  async setMode(mode: CatalogMode, missingIds: string[] = []): Promise<void> {
    const res = await fetch(`${this.baseUrl}/api/test/catalog`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, missingIds }) });
    if (!res.ok) throw new Error(`POST /api/test/catalog -> ${res.status} ${await res.text()}`);
  }
  /** Items whose lookup answers "not found" (item vanished from the provider). */
  vanish(...ids: string[]) { return this.setMode('normal', ids); }
  reset() { return this.setMode('normal'); }
}
