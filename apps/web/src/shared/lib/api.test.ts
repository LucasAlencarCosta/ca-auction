import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API, TURNSTILE_HEADER } from '@leiloes/shared';
import { mockFetch } from '@/test/utils';

vi.mock('./turnstile', () => ({
  getToken: vi.fn(async () => 'fresh-token'),
  ensurePass: vi.fn(async () => undefined),
  invalidatePass: vi.fn(),
}));
vi.mock('./navigate', () => ({ navigateTo: vi.fn(), currentPath: vi.fn(() => '/auctions') }));

import { ApiClientError, http, parseJsonBody, toApiClientError, withQuery } from './api';
import * as turnstile from './turnstile';
import * as navigate from './navigate';

describe('api client', () => {
  beforeEach(() => {
    vi.mocked(turnstile.getToken).mockClear();
    vi.mocked(turnstile.ensurePass).mockClear();
    vi.mocked(navigate.navigateTo).mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('builds query strings skipping empty values', () => {
    expect(withQuery('/api/lots', { area: 'live', page: 2, q: '', minCents: undefined })).toBe('/api/lots?area=live&page=2');
  });

  it('parses JSON bodies and tolerates empty or non-JSON ones', () => {
    expect(parseJsonBody('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonBody('')).toBeUndefined();
    expect(parseJsonBody('<html>boom</html>')).toBeUndefined();
  });

  it('builds ApiClientError from a body, defaulting the code by status class', () => {
    expect(toApiClientError(409, { code: 'BID_TOO_LOW', message: 'm', data: { x: 1 } })).toMatchObject({
      code: 'BID_TOO_LOW',
      message: 'm',
      status: 409,
      data: { x: 1 },
    });
    expect(toApiClientError(503, undefined)).toMatchObject({ code: 'INTERNAL_ERROR', message: 'Something went wrong.', status: 503 });
    expect(toApiClientError(400, null)).toMatchObject({ code: 'VALIDATION_FAILED', status: 400 });
  });

  it('GET waits for the read pass, sends cookies and carries no Turnstile header', async () => {
    const { calls, fn } = mockFetch({ 'GET /api/time': { body: { serverNow: 'x' } } });
    const res = await http.get<{ serverNow: string }>(API.time);
    expect(res.serverNow).toBe('x');
    expect(turnstile.ensurePass).toHaveBeenCalledTimes(1);
    expect(turnstile.getToken).not.toHaveBeenCalled();
    expect(calls[0]!.headers[TURNSTILE_HEADER]).toBeUndefined();
    expect(fn.mock.calls[0]![1]).toMatchObject({ credentials: 'include', method: 'GET' });
  });

  it.each(['post', 'put', 'patch', 'delete'] as const)('%s injects a fresh Turnstile token', async (verb) => {
    const { calls } = mockFetch({ [`${verb.toUpperCase()} /api/x`]: { body: { ok: true } } });
    await (verb === 'delete' ? http.delete('/api/x') : http[verb]('/api/x', { a: 1 }));
    expect(turnstile.getToken).toHaveBeenCalledTimes(1);
    expect(calls[0]!.headers[TURNSTILE_HEADER]).toBe('fresh-token');
  });

  it('asks for a new token on every write', async () => {
    mockFetch({ 'POST /api/x': { body: {} } });
    await http.post('/api/x', {});
    await http.post('/api/x', {});
    expect(turnstile.getToken).toHaveBeenCalledTimes(2);
  });

  it('sends JSON bodies', async () => {
    const { calls } = mockFetch({ 'POST /api/x': { body: {} } });
    await http.post('/api/x', { amountCents: 500 });
    expect(calls[0]!.body).toEqual({ amountCents: 500 });
    expect(calls[0]!.headers['Content-Type']).toBe('application/json');
  });

  it('maps API errors to ApiClientError {code, message, data, status}', async () => {
    mockFetch({
      'POST /api/lots/1/bids': {
        status: 409,
        body: { code: 'BID_BELOW_MINIMUM', message: 'Your bid is below the minimum accepted.', data: { minNextBidCents: 11000 } },
      },
    });
    const err = (await http.post('/api/lots/1/bids', { amountCents: 1 }).catch((e: unknown) => e)) as ApiClientError;
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ code: 'BID_BELOW_MINIMUM', status: 409, data: { minNextBidCents: 11000 } });
    expect(err.message).toBe('Your bid is below the minimum accepted.');
  });

  it('falls back to INTERNAL_ERROR for non-JSON 5xx responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>boom</html>', { status: 502 })));
    await expect(http.get('/api/x')).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 502 });
  });

  it('maps network failures to NETWORK_UNAVAILABLE', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(http.get('/api/x')).rejects.toMatchObject({ code: 'NETWORK_UNAVAILABLE', status: 0 });
  });

  it('navigates to /verification-failed on TURNSTILE_FAILED', async () => {
    mockFetch({ 'GET /api/x': { status: 403, body: { code: 'TURNSTILE_FAILED', message: 'nope' } } });
    await expect(http.get('/api/x')).rejects.toMatchObject({ code: 'TURNSTILE_FAILED' });
    expect(navigate.navigateTo).toHaveBeenCalledWith('/verification-failed');
    expect(turnstile.invalidatePass).toHaveBeenCalled();
  });

  it('fails with TURNSTILE_FAILED (and navigates) when no token can be obtained', async () => {
    vi.mocked(turnstile.getToken).mockRejectedValueOnce(new Error('blocked'));
    const { fn } = mockFetch({});
    await expect(http.post('/api/x', {})).rejects.toMatchObject({ code: 'TURNSTILE_FAILED' });
    expect(fn).not.toHaveBeenCalled();
    expect(navigate.navigateTo).toHaveBeenCalledWith('/verification-failed');
  });
});
