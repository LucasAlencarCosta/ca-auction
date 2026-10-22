import { describe, expect, it } from 'vitest';
import { i18n } from '@/shared/i18n';
import { formatCountdown, formatDate, formatDateTime, formatMoney, formatRelative } from './format';

describe('format helpers', () => {
  it('formats BRL cents with the locale notation', () => {
    expect(formatMoney(123456, 'pt-BR')).toBe('R$ 1.234,56');
    expect(formatMoney(123456, 'en')).toBe('R$1,234.56');
    expect(formatMoney(0, 'en')).toBe('R$0.00');
  });

  it('follows the active language when no locale is given', async () => {
    await i18n.changeLanguage('pt-BR');
    expect(formatMoney(100)).toBe('R$ 1,00');
    await i18n.changeLanguage('en');
    expect(formatMoney(100)).toBe('R$1.00');
  });

  it('formats dates and date-times (with an explicit time zone)', () => {
    const iso = '2026-10-22T15:30:00.000Z';
    expect(formatDate(iso, 'en')).toMatch(/2026/);
    const dt = formatDateTime(iso, 'en');
    expect(dt).toMatch(/2026/);
    expect(dt).toMatch(/[A-Z]{3,4}|GMT/); // zone name present
    expect(formatDateTime(iso, 'pt-BR')).toMatch(/2026/);
  });

  it('formats countdowns', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(-5000)).toBe('00:00');
    expect(formatCountdown(65_000)).toBe('01:05');
    expect(formatCountdown(3_725_000)).toBe('01:02:05');
    expect(formatCountdown(90_061_000)).toBe('1d 01:01:01');
  });

  it('formats relative times in both languages', () => {
    const now = Date.parse('2026-10-22T12:00:00Z');
    expect(formatRelative('2026-10-22T11:55:00Z', now, 'en')).toBe('5 minutes ago');
    expect(formatRelative('2026-10-22T14:00:00Z', now, 'en')).toBe('in 2 hours');
    expect(formatRelative('2026-10-22T11:55:00Z', now, 'pt-BR')).toMatch(/5 minutos/);
  });
});
