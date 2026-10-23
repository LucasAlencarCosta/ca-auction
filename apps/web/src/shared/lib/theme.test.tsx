import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (e: { matches: boolean }) => void;

/** Controllable `prefers-color-scheme` (jsdom has no matchMedia). */
function mockSystemTheme(initial: 'light' | 'dark') {
  let dark = initial === 'dark';
  const listeners = new Set<Listener>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query.includes('prefers-color-scheme: dark') ? dark : false;
    },
    media: query,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  }));
  return {
    set(next: 'light' | 'dark') {
      dark = next === 'dark';
      listeners.forEach((l) => l({ matches: dark }));
    },
  };
}

// a fresh module per test: the OS-change listener is registered once per module instance
async function loadTheme() {
  vi.resetModules();
  return import('./theme');
}

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(() => vi.unstubAllGlobals());

describe('theme resolution', () => {
  it('defaults to the OS preference when nothing is stored', async () => {
    mockSystemTheme('dark');
    const { getTheme, getStoredTheme } = await loadTheme();
    expect(getStoredTheme()).toBeNull();
    expect(getTheme()).toBe('dark');
  });

  it('falls back to light without matchMedia', async () => {
    const { getTheme } = await loadTheme();
    expect(getTheme()).toBe('light');
  });

  it('a stored manual choice wins over the OS preference', async () => {
    mockSystemTheme('dark');
    localStorage.setItem('theme', 'light');
    const { getTheme } = await loadTheme();
    expect(getTheme()).toBe('light');
  });

  it('ignores a corrupt stored value', async () => {
    mockSystemTheme('light');
    localStorage.setItem('theme', 'purple');
    const { getTheme, getStoredTheme } = await loadTheme();
    expect(getStoredTheme()).toBeNull();
    expect(getTheme()).toBe('light');
  });

  it('initTheme paints the resolved theme WITHOUT persisting it (it must keep following the OS)', async () => {
    mockSystemTheme('dark');
    const { initTheme } = await loadTheme();
    initTheme();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBeNull();
  });

  it('follows live OS changes only while there is no manual choice', async () => {
    const system = mockSystemTheme('light');
    const { initTheme } = await loadTheme();
    initTheme();
    act(() => system.set('dark'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBeNull();
    localStorage.setItem('theme', 'light');
    act(() => system.set('light'));
    act(() => system.set('dark'));
    expect(document.documentElement.dataset.theme).toBe('dark'); // unchanged from before the manual choice: the OS event was ignored
  });
});

describe('useTheme', () => {
  it('starts from the system theme and reports followsSystem', async () => {
    mockSystemTheme('dark');
    const { useTheme } = await loadTheme();
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('dark');
    expect(result.current.followsSystem).toBe(true);
  });

  it('toggle flips, paints <html data-theme> and persists to localStorage("theme")', async () => {
    mockSystemTheme('light');
    const { useTheme } = await loadTheme();
    const { result } = renderHook(() => useTheme());
    act(() => result.current.toggle());
    expect(result.current.theme).toBe('dark');
    expect(result.current.followsSystem).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    act(() => result.current.toggle());
    expect(result.current.theme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('setTheme sets an explicit theme and useSystem forgets it', async () => {
    mockSystemTheme('dark');
    const { useTheme } = await loadTheme();
    const { result } = renderHook(() => useTheme());
    act(() => result.current.setTheme('light'));
    expect(result.current.theme).toBe('light');
    act(() => result.current.useSystem());
    expect(localStorage.getItem('theme')).toBeNull();
    expect(result.current.theme).toBe('dark');
    expect(result.current.followsSystem).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('two hook instances stay in sync', async () => {
    mockSystemTheme('light');
    const { useTheme } = await loadTheme();
    const a = renderHook(() => useTheme());
    const b = renderHook(() => useTheme());
    act(() => a.result.current.toggle());
    expect(b.result.current.theme).toBe('dark');
  });

  it('survives unavailable storage', async () => {
    mockSystemTheme('light');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { useTheme } = await loadTheme();
    const { result } = renderHook(() => useTheme());
    expect(result.current.theme).toBe('light');
    expect(() => act(() => result.current.toggle())).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');
    vi.restoreAllMocks();
  });
});
