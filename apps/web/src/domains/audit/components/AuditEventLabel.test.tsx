import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/shared/i18n';
import { renderWithProviders } from '@/test/utils';
import { AuditEventLabel } from './AuditEventLabel';

const render = (row: Parameters<typeof AuditEventLabel>[0]['row']) => renderWithProviders(<AuditEventLabel row={row} />);

describe('AuditEventLabel (BR-AUD-07, BR-PRIV-02)', () => {
  it('BID: shows the bidder pseudonym, never anything else', () => {
    render({ type: 'BID', pseudonym: '7F3A', meta: null });
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Bidder 7F3A');
    expect(screen.getByTestId('audit-event-label')).toHaveAttribute('data-pseudonym', '7F3A');
  });

  it('EXTENSION: "+2 min extension" from meta.addedMs', () => {
    render({ type: 'EXTENSION', pseudonym: null, meta: { addedMs: 120_000 } });
    expect(screen.getByTestId('audit-event-label')).toHaveAttribute('data-type', 'EXTENSION');
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('+2 min extension');
  });

  it('EXTENSION: falls back to a generic sentence when meta has no usable addedMs', () => {
    render({ type: 'EXTENSION', pseudonym: null, meta: { addedMs: 'x' } });
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Time extension');
  });

  it('CANCELLED', () => {
    render({ type: 'CANCELLED', pseudonym: null, meta: null });
    expect(screen.getByTestId('audit-event-label')).toHaveAttribute('data-type', 'CANCELLED');
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Lot cancelled by the auctioneer');
  });

  it('CLOSED: sold shows the winner pseudonym, unsold says there is no winner, unknown outcome stays generic', () => {
    const { unmount } = render({ type: 'CLOSED', pseudonym: 'B21C', meta: { outcome: 'SOLD' } });
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Lot closed · sold to Bidder B21C');
    unmount();
    const second = render({ type: 'CLOSED', pseudonym: null, meta: { outcome: 'UNSOLD' } });
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Lot closed · no winner');
    second.unmount();
    render({ type: 'CLOSED', pseudonym: null, meta: null });
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Lot closed');
  });

  it('is fully translated in pt-BR', async () => {
    await i18n.changeLanguage('pt-BR');
    const { rerender } = render({ type: 'EXTENSION', pseudonym: null, meta: { addedMs: 120_000 } });
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Prorrogação de +2 min');
    rerender(<AuditEventLabel row={{ type: 'CLOSED', pseudonym: 'B21C', meta: { outcome: 'SOLD' } }} />);
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Lote encerrado · arrematado por Licitante B21C');
    rerender(<AuditEventLabel row={{ type: 'CANCELLED', pseudonym: null, meta: null }} />);
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Lote cancelado pelo leiloeiro');
    rerender(<AuditEventLabel row={{ type: 'BID', pseudonym: '7F3A', meta: null }} />);
    expect(screen.getByTestId('audit-event-label')).toHaveTextContent('Licitante 7F3A');
  });
});
