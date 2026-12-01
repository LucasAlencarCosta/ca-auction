import { ClockService } from '../shared/clock.service';

/** BR-TIME-04 / BR-QA-06: the single clock of the system can be moved forward and reset in test mode. */
describe('ClockService', () => {
  afterEach(() => jest.useRealTimers());

  it('returns real time when no offset is set', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00.000Z'));
    expect(new ClockService().now().toISOString()).toBe('2026-10-22T12:00:00.000Z');
  });

  it('advances by the given milliseconds and accumulates', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00.000Z'));
    const clock = new ClockService();
    clock.advance(60_000);
    clock.advance(30_000);
    expect(clock.now().toISOString()).toBe('2026-10-22T12:01:30.000Z');
  });

  it('setNow pins the clock to an instant that keeps ticking with real time', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00.000Z'));
    const clock = new ClockService();
    clock.setNow(new Date('2030-01-01T00:00:00.000Z'));
    expect(clock.now().toISOString()).toBe('2030-01-01T00:00:00.000Z');
    jest.advanceTimersByTime(5_000);
    expect(clock.now().toISOString()).toBe('2030-01-01T00:00:05.000Z');
  });

  it('reset drops any offset', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-10-22T12:00:00.000Z'));
    const clock = new ClockService();
    clock.advance(3_600_000);
    clock.reset();
    expect(clock.now().toISOString()).toBe('2026-10-22T12:00:00.000Z');
  });
});
