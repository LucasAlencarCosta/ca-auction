import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/shared/i18n';
import { formatMoney } from '@/shared/lib/format';
import { renderWithProviders } from '@/test/utils';
import { AuditEntryTable } from './AuditEntryTable';
import { makeAuditEntries, makeTamperedAudit } from './auditFixtures';

describe('AuditEntryTable (BR-AUD-01, BR-AUD-05, BR-AUD-07)', () => {
  it('is a table with a caption and column headers; rows follow the chain order even if the input is shuffled', () => {
    renderWithProviders(<AuditEntryTable entries={[...makeAuditEntries()].reverse()} />);
    const table = screen.getByRole('table', { name: 'Audited history of the lot, in order' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['No.', 'Bidder / event', 'Amount', 'Time', 'Verification']);
    const seqs = screen.getAllByTestId('audit-entry-seq').map((el) => el.textContent);
    expect(seqs).toEqual(['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8']);
  });

  it('intact: every row matches and nothing is flagged', () => {
    renderWithProviders(<AuditEntryTable entries={makeAuditEntries()} firstBrokenSeq={null} />);
    const chips = screen.getAllByTestId('audit-entry-chip');
    expect(chips).toHaveLength(8);
    chips.forEach((chip) => {
      expect(chip).toHaveAttribute('data-verified', 'true');
      expect(chip).toHaveTextContent('Matches');
    });
    expect(screen.queryByTestId('audit-first-broken')).toBeNull();
    screen.getAllByTestId('audit-entry-row').forEach((row) => expect(row).not.toHaveClass('bad'));
  });

  it('renders bids with pseudonym and amount, and events from type + meta', () => {
    renderWithProviders(<AuditEntryTable entries={makeAuditEntries()} />);
    const rows = screen.getAllByTestId('audit-entry-row');
    expect(rows[0]).toHaveTextContent('Bidder 7F3A');
    expect(within(rows[0]!).getByTestId('audit-entry-amount')).toHaveTextContent(formatMoney(60000, 'en'));
    expect(rows[5]).toHaveTextContent('+2 min extension');
    expect(within(rows[5]!).queryByTestId('audit-entry-amount')).toBeNull();
    expect(rows[7]).toHaveTextContent('Lot closed · sold to Bidder B21C');
  });

  it('tampered: the first broken row is marked and it plus every later row is flagged "not trustworthy"', () => {
    const view = makeTamperedAudit(4);
    renderWithProviders(<AuditEntryTable entries={view.entries} firstBrokenSeq={view.firstBrokenSeq} />);
    const rows = screen.getAllByTestId('audit-entry-row');
    rows.forEach((row, i) => {
      const seq = i + 1;
      const chip = within(row).getByTestId('audit-entry-chip');
      if (seq < 4) {
        expect(row).not.toHaveClass('bad');
        expect(chip).toHaveAttribute('data-verified', 'true');
      } else {
        expect(row).toHaveClass('bad');
        expect(chip).toHaveAttribute('data-verified', 'false');
        expect(chip).toHaveTextContent('Not trustworthy');
      }
    });
    const marker = screen.getByTestId('audit-first-broken');
    expect(marker).toHaveTextContent('Break starts here');
    expect(rows[3]).toContainElement(marker);
    expect(screen.getAllByTestId('audit-first-broken')).toHaveLength(1);
  });

  it('flags rows from the break point even when the server marked them ok', () => {
    renderWithProviders(<AuditEntryTable entries={makeAuditEntries()} firstBrokenSeq={7} />);
    const chips = screen.getAllByTestId('audit-entry-chip').map((c) => c.getAttribute('data-verified'));
    expect(chips).toEqual(['true', 'true', 'true', 'true', 'true', 'true', 'false', 'false']);
  });

  it('shows the empty state and the footer', () => {
    renderWithProviders(<AuditEntryTable entries={[]} footer={<p data-testid="footer">done</p>} />);
    expect(screen.getByTestId('audit-entry-table-empty')).toHaveTextContent('No bids were recorded for this lot yet.');
    expect(screen.getByTestId('footer')).toBeInTheDocument();
  });

  it('is translated in pt-BR', async () => {
    await i18n.changeLanguage('pt-BR');
    const view = makeTamperedAudit(4);
    renderWithProviders(<AuditEntryTable entries={view.entries} firstBrokenSeq={view.firstBrokenSeq} />);
    expect(screen.getByRole('table', { name: 'Histórico auditado do lote, em ordem' })).toBeInTheDocument();
    expect(screen.getAllByText('Não confiável')).toHaveLength(5);
    expect(screen.getAllByText('Confere')).toHaveLength(3);
    expect(screen.getByTestId('audit-first-broken')).toHaveTextContent('A quebra começa aqui');
  });
});
