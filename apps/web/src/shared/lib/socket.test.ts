import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EVT } from '@leiloes/shared';

/** Minimal Socket.IO client double: an event emitter with connect/disconnect state. */
class FakeSocket {
  connected = false;
  active = false;
  emitted: [string, unknown][] = [];
  private handlers = new Map<string, Set<(...a: unknown[]) => void>>();
  connect = vi.fn(() => {
    this.active = true;
    return this;
  });
  disconnect = vi.fn(() => {
    this.connected = false;
    this.active = false;
    return this;
  });
  on(evt: string, fn: (...a: unknown[]) => void) {
    if (!this.handlers.has(evt)) this.handlers.set(evt, new Set());
    this.handlers.get(evt)!.add(fn);
    return this;
  }
  off(evt: string, fn: (...a: unknown[]) => void) {
    this.handlers.get(evt)?.delete(fn);
    return this;
  }
  emit(evt: string, payload?: unknown) {
    this.emitted.push([evt, payload]);
    return this;
  }
  /** Server -> client. */
  receive(evt: string, payload?: unknown) {
    for (const fn of [...(this.handlers.get(evt) ?? [])]) fn(payload);
  }
  listenerCount(evt: string) {
    return this.handlers.get(evt)?.size ?? 0;
  }
}

let created: FakeSocket[] = [];
const ioMock = vi.fn((_url?: unknown, _opts?: unknown) => {
  const s = new FakeSocket();
  created.push(s);
  return s;
});
vi.mock('socket.io-client', () => ({ io: (...args: unknown[]) => ioMock(...(args as [unknown, unknown])) }));

let currentUser: { id: string } | null = null;
vi.mock('@/domains/auth', () => ({ useAuth: () => ({ user: currentUser }) }));

const ensurePass = vi.fn(async () => undefined);
vi.mock('./turnstile', () => ({ ensurePass: (...a: unknown[]) => ensurePass(...(a as [])) }));

import { useLotSocket, useUserSocket } from './socket';

const flush = () => act(async () => { await Promise.resolve(); });

describe('realtime socket hook (BR-PERF-03)', () => {
  beforeEach(() => {
    created = [];
    ioMock.mockClear();
    ensurePass.mockClear();
    currentUser = null;
  });

  it('visitors never open a socket (they poll instead) and stay idle', () => {
    const { result } = renderHook(() => useLotSocket('lot-1'));
    expect(ioMock).not.toHaveBeenCalled();
    expect(result.current).toBe('idle');
  });

  it('signed-in users get a cookie-carrying connection that waits for the read pass before connecting', async () => {
    currentUser = { id: 'u1' };
    const { result } = renderHook(() => useLotSocket('lot-1'));
    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(ioMock.mock.calls[0]![0]).toMatchObject({ path: '/socket.io', withCredentials: true, autoConnect: false });
    await flush();
    expect(ensurePass).toHaveBeenCalled();
    expect(created[0]!.connect).toHaveBeenCalledTimes(1);
    expect(result.current).toBe('connecting');
  });

  it('still tries to connect when the pass cannot be obtained (the server then refuses)', async () => {
    currentUser = { id: 'u1' };
    ensurePass.mockRejectedValueOnce(new Error('no pass'));
    renderHook(() => useLotSocket('lot-1'));
    await flush();
    expect(created[0]!.connect).toHaveBeenCalledTimes(1);
  });

  it('joins the lot room on connect and again after every reconnection, with status transitions', async () => {
    currentUser = { id: 'u1' };
    const { result } = renderHook(() => useLotSocket('lot-1'));
    await flush();
    const s = created[0]!;

    act(() => { s.connected = true; s.receive('connect'); });
    expect(result.current).toBe('connected');
    expect(s.emitted.filter(([e]) => e === EVT.JOIN)).toEqual([[EVT.JOIN, { lotId: 'lot-1' }]]);

    act(() => { s.connected = false; s.receive('disconnect'); });
    expect(result.current).toBe('reconnecting');
    act(() => { s.connected = true; s.receive('connect'); });
    expect(result.current).toBe('connected');
    expect(s.emitted.filter(([e]) => e === EVT.JOIN)).toHaveLength(2);

    act(() => { s.connected = false; s.receive('connect_error'); });
    expect(result.current).toBe('reconnecting');
  });

  it('delivers events of its own lot, ignores other lots and passes private events through', async () => {
    currentUser = { id: 'u1' };
    const onBid = vi.fn();
    const onSnapshot = vi.fn();
    const onWallet = vi.fn();
    const onClosed = vi.fn();
    renderHook(() => useLotSocket('lot-1', { onBid, onSnapshot, onWallet, onClosed }));
    await flush();
    const s = created[0]!;

    act(() => {
      s.receive(EVT.BID, { lotId: 'lot-1', bid: { seq: 1 } });
      s.receive(EVT.BID, { lotId: 'lot-2', bid: { seq: 9 } });
      s.receive(EVT.SNAPSHOT, { id: 'lot-1' });
      s.receive(EVT.SNAPSHOT, { id: 'lot-2' });
      s.receive(EVT.WALLET, { wallet: { totalCents: 1 } });
      s.receive(EVT.CLOSED, { lotId: 'lot-2' });
      s.receive(EVT.CLOSED, { lotId: 'lot-1' });
    });
    expect(onBid).toHaveBeenCalledTimes(1);
    expect(onBid.mock.calls[0]![0].lotId).toBe('lot-1');
    expect(onSnapshot).toHaveBeenCalledTimes(1);
    expect(onWallet).toHaveBeenCalledTimes(1);
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it('always calls the latest handlers without resubscribing', async () => {
    currentUser = { id: 'u1' };
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = renderHook(({ h }) => useLotSocket('lot-1', { onBid: h }), { initialProps: { h: first } });
    await flush();
    const s = created[0]!;
    const listeners = s.listenerCount(EVT.BID);
    rerender({ h: second });
    expect(s.listenerCount(EVT.BID)).toBe(listeners);
    act(() => s.receive(EVT.BID, { lotId: 'lot-1' }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('leaves the room when its consumer unmounts while another one keeps the connection open', async () => {
    currentUser = { id: 'u1' };
    const lot = renderHook(() => useLotSocket('lot-1'));
    const user = renderHook(() => useUserSocket({}));
    await flush();
    const s = created[0]!;
    act(() => { s.connected = true; s.receive('connect'); });
    lot.unmount();
    expect(s.emitted).toContainEqual([EVT.LEAVE, { lotId: 'lot-1' }]);
    expect(s.listenerCount(EVT.BID)).toBe(0);
    expect(s.disconnect).not.toHaveBeenCalled();
    user.unmount();
  });

  it('closes the connection when the last consumer unmounts, and a later consumer opens a new one', async () => {
    currentUser = { id: 'u1' };
    const { unmount } = renderHook(() => useLotSocket('lot-1'));
    await flush();
    const s = created[0]!;
    act(() => { s.connected = true; s.receive('connect'); });
    unmount();
    expect(s.disconnect).toHaveBeenCalledTimes(1);
    expect(s.listenerCount(EVT.BID)).toBe(0);

    renderHook(() => useLotSocket('lot-2'));
    expect(ioMock).toHaveBeenCalledTimes(2);
  });

  it('shares ONE connection between consumers and closes it only after the last one leaves', async () => {
    currentUser = { id: 'u1' };
    const a = renderHook(() => useLotSocket('lot-1'));
    const b = renderHook(() => useUserSocket({}));
    await flush();
    expect(ioMock).toHaveBeenCalledTimes(1);
    a.unmount();
    expect(created[0]!.disconnect).not.toHaveBeenCalled();
    b.unmount();
    expect(created[0]!.disconnect).toHaveBeenCalledTimes(1);
  });

  it('the user-only hook never joins a lot room', async () => {
    currentUser = { id: 'u1' };
    const onOutbid = vi.fn();
    renderHook(() => useUserSocket({ onOutbid }));
    await flush();
    const s = created[0]!;
    act(() => { s.connected = true; s.receive('connect'); });
    expect(s.emitted.filter(([e]) => e === EVT.JOIN)).toEqual([]);
    act(() => s.receive(EVT.OUTBID, { lotId: 'any' }));
    expect(onOutbid).toHaveBeenCalledTimes(1);
  });
});
