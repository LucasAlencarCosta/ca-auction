import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/shared/i18n';
import { renderWithProviders } from '@/test/utils';
import { AuditSeal } from './AuditSeal';
import { formatVerifiedAt } from './auditFormat';

const VERIFIED_AT = '2026-10-22T20:52:03.000Z';

describe('AuditSeal (BR-AUD-02, BR-AUD-05)', () => {
  it('INTACT: green seal announced as a status, with the verification time and entry count', () => {
    renderWithProviders(<AuditSeal status="INTACT" firstBrokenSeq={null} verifiedAt={VERIFIED_AT} entryCount={7} />);
    const seal = screen.getByRole('status');
    expect(seal).toBe(screen.getByTestId('audit-seal'));
    expect(seal).toHaveAttribute('data-status', 'INTACT');
    expect(seal).toHaveAttribute('data-tone', 'ok');
    expect(seal).toHaveTextContent('Intact history');
    expect(screen.getByTestId('audit-seal-text')).toHaveTextContent('Entries checked in order: 7');
    expect(screen.getByTestId('audit-verified-at')).toHaveTextContent(`Verified on ${formatVerifiedAt(VERIFIED_AT, 'en')}`);
    expect(screen.getByTestId('audit-verified-at')).toHaveAttribute('datetime', VERIFIED_AT);
  });

  it('TAMPERED: red seal naming the first broken sequence number', () => {
    renderWithProviders(<AuditSeal status="TAMPERED" firstBrokenSeq={4} verifiedAt={VERIFIED_AT} entryCount={7} />);
    const seal = screen.getByRole('status');
    expect(seal).toHaveAttribute('data-status', 'TAMPERED');
    expect(seal).toHaveAttribute('data-tone', 'bad');
    expect(seal).toHaveAttribute('data-first-broken-seq', '4');
    expect(seal).toHaveTextContent('Tampered history');
    expect(screen.getByTestId('audit-seal-text')).toHaveTextContent('from entry #4');
  });

  it('is translated in pt-BR', async () => {
    await i18n.changeLanguage('pt-BR');
    renderWithProviders(<AuditSeal status="TAMPERED" firstBrokenSeq={4} verifiedAt={VERIFIED_AT} entryCount={7} />);
    expect(screen.getByRole('status')).toHaveTextContent('Histórico adulterado');
    expect(screen.getByTestId('audit-seal-text')).toHaveTextContent('a partir do registro #4');
    expect(screen.getByTestId('audit-verified-at')).toHaveTextContent('Verificado em');
  });
});
