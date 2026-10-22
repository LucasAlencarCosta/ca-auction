import { describe, expect, it } from 'vitest';
import { safeNext } from './safeNext';

describe('safeNext', () => {
  it.each([
    ['/wallet', '/wallet'],
    ['/lots/1?x=1', '/lots/1?x=1'],
    ['//evil.example.com', '/'],
    ['https://evil.example.com', '/'],
    ['/\\evil', '/'],
    ['', '/'],
    [null, '/'],
    [undefined, '/'],
  ])('%s -> %s', (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });
});
