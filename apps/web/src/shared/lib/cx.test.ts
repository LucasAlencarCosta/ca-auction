import { describe, expect, it } from 'vitest';
import { cx } from './cx';

describe('cx', () => {
  it('joins class names with a single space', () => {
    expect(cx('a', 'b', 'c')).toBe('a b c');
  });

  it('skips false, null, undefined and empty strings', () => {
    expect(cx('a', false, null, undefined, '', 'b')).toBe('a b');
  });

  it('supports conditional classes', () => {
    const hot = true;
    const ended = false;
    expect(cx('timer', hot && 'hot', ended && 'ended')).toBe('timer hot');
  });

  it('returns an empty string when nothing is left', () => {
    expect(cx()).toBe('');
    expect(cx(false, null, undefined)).toBe('');
  });
});
