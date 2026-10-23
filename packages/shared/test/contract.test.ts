import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLES, ERRORS, PERMISSIONS, lotRoom, userRoom } from '../src';

describe('default roles (BR-RBAC-02, BR-RBAC-05)', () => {
  const role = (name: string) => DEFAULT_ROLES.find((r) => r.name === name)!;

  it('defines a bidder and an auctioneer, both open for public sign-up', () => {
    expect(DEFAULT_ROLES.map((r) => r.name).sort()).toEqual(['auctioneer', 'bidder']);
    expect(DEFAULT_ROLES.every((r) => r.publicSignup)).toBe(true);
  });
  it('the buying/selling split comes only from permissions (BR-USER-01)', () => {
    expect(role('bidder').permissions).toContain(PERMISSIONS.BID_PLACE);
    expect(role('bidder').permissions).not.toContain(PERMISSIONS.LOT_CREATE);
    expect(role('auctioneer').permissions).toContain(PERMISSIONS.LOT_CREATE);
    expect(role('auctioneer').permissions).not.toContain(PERMISSIONS.BID_PLACE);
  });
  it('only references permissions that exist', () => {
    const known = new Set<string>(Object.values(PERMISSIONS));
    for (const r of DEFAULT_ROLES) for (const p of r.permissions) expect(known.has(p)).toBe(true);
  });
});

describe('error catalog', () => {
  it('has an English message and a valid HTTP status for every code', () => {
    for (const [code, e] of Object.entries(ERRORS)) {
      expect(e.message.length, code).toBeGreaterThan(5);
      expect(e.status, code).toBeGreaterThanOrEqual(400);
      expect(e.status, code).toBeLessThan(600);
      expect(e.message, code).toMatch(/^[\x20-\x7e]+$/); // ASCII English only (the web translates by code)
    }
  });
});

describe('socket rooms', () => {
  it('builds stable room names', () => {
    expect(lotRoom('abc')).toBe('lot:abc');
    expect(userRoom('u1')).toBe('user:u1');
  });
});
