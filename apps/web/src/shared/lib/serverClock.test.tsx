import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetServerClock, serverNow, syncServerClock, useCountdown, getClockOffset } from './serverClock';

// useServerClock triggers a GET /api/time when nothing synced; the tests sync first, so no request happens.
describe('server clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-22T12:00:00.000Z'));
    resetServerClock();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetServerClock();
  });

  it('computes the offset from the server time', () => {
    syncServerClock('2026-10-22T12:00:10.000Z');
    expect(getClockOffset()).toBe(10_000);
    expect(serverNow()).toBe(Date.parse('2026-10-22T12:00:10.000Z'));
  });

  it('ignores invalid server times', () => {
    syncServerClock('not-a-date');
    expect(getClockOffset()).toBe(0);
  });

  it('counts down by the SERVER clock, not the local one (BR-TIME-04)', () => {
    syncServerClock('2026-10-22T12:01:00.000Z'); // server is 60 s ahead of this browser
    const { result } = renderHook(() => useCountdown('2026-10-22T12:02:00.000Z'));
    expect(result.current).toBe(60_000);
    act(() => void vi.advanceTimersByTime(10_000));
    expect(result.current).toBe(50_000);
  });

  it('stops at zero and handles a missing end', () => {
    syncServerClock('2026-10-22T12:00:00.000Z');
    const { result } = renderHook(() => useCountdown('2026-10-22T12:00:01.000Z'));
    act(() => void vi.advanceTimersByTime(5_000));
    expect(result.current).toBe(0);
    const none = renderHook(() => useCountdown(null));
    expect(none.result.current).toBe(0);
  });

  it('restarts when the end moves (anti-sniping extension)', () => {
    syncServerClock('2026-10-22T12:00:00.000Z');
    const { result, rerender } = renderHook(({ end }) => useCountdown(end), { initialProps: { end: '2026-10-22T12:01:00.000Z' } });
    expect(result.current).toBe(60_000);
    rerender({ end: '2026-10-22T12:03:00.000Z' });
    expect(result.current).toBe(180_000);
  });
});
