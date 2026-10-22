import { screen, fireEvent, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import { i18n } from '@/shared/i18n';
import { resetServerClock, syncServerClock } from '@/shared/lib/serverClock';
import {
  Banner,
  Button,
  ButtonLink,
  Chip,
  Countdown,
  DataTable,
  EmptyState,
  KeyValueList,
  Money,
  Pagination,
  SectionHeader,
  Skeleton,
  Spinner,
  StatCard,
  StatusSeal,
  Stage,
  Tabs,
  pageWindow,
} from '.';

describe('Button', () => {
  it('renders variants/sizes and passes data-testid', () => {
    renderWithProviders(
      <Button variant="gold" size="sm" data-testid="b">
        Go
      </Button>,
    );
    const b = screen.getByTestId('b');
    expect(b).toHaveClass('btn', 'btn-gold', 'btn-sm');
    expect(b).toHaveAttribute('type', 'button');
  });

  it('is disabled and busy while loading, and does not fire clicks', () => {
    const onClick = vi.fn();
    renderWithProviders(
      <Button loading onClick={onClick} data-testid="b">
        Save
      </Button>,
    );
    const b = screen.getByTestId('b');
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('ButtonLink renders a link with button classes', () => {
    renderWithProviders(
      <ButtonLink to="/x" variant="outline" data-testid="l">
        Link
      </ButtonLink>,
    );
    expect(screen.getByTestId('l')).toHaveAttribute('href', '/x');
    expect(screen.getByTestId('l')).toHaveClass('btn', 'btn-outline');
  });
});

describe('Chip / Banner / Spinner / Skeleton', () => {
  it('Chip applies the tone class', () => {
    renderWithProviders(
      <Chip tone="ok" data-testid="c">
        ok
      </Chip>,
    );
    expect(screen.getByTestId('c')).toHaveClass('chip', 'ok');
  });

  it('Banner uses alert role for bad/warn and shows title, body and action', () => {
    renderWithProviders(
      <Banner tone="bad" title="Title" action={<button>Act</button>} data-testid="bn">
        Body
      </Banner>,
    );
    const banner = screen.getByTestId('bn');
    expect(banner).toHaveClass('banner', 'bad');
    expect(banner).toHaveAttribute('role', 'alert');
    expect(screen.getByText('Title')).toBeInTheDocument();
    expect(screen.getByText('Body')).toBeInTheDocument();
    expect(screen.getByText('Act')).toBeInTheDocument();
  });

  it('Spinner has an accessible translated label', () => {
    renderWithProviders(<Spinner data-testid="sp" />);
    expect(screen.getByTestId('sp')).toHaveTextContent('Loading');
  });

  it('Skeleton is decorative', () => {
    renderWithProviders(<Skeleton width={40} height={10} data-testid="sk" />);
    expect(screen.getByTestId('sk')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Stage', () => {
  it('renders the image and falls back when it fails or is absent', () => {
    const { rerender } = renderWithProviders(<Stage src="/a.jpg" alt="Black Lotus" data-testid="st" />);
    const img = screen.getByAltText('Black Lotus');
    expect(img).toHaveAttribute('src', '/a.jpg');
    fireEvent.error(img);
    expect(screen.getByTestId('stage-fallback')).toHaveTextContent('Image unavailable');
    rerender(<Stage src={null} alt="Black Lotus" data-testid="st" />);
    expect(screen.getByTestId('stage-fallback')).toBeInTheDocument();
  });
});

describe('Money', () => {
  it('formats cents with the active language and re-renders when it changes', async () => {
    renderWithProviders(<Money cents={123456} data-testid="m" />);
    expect(screen.getByTestId('m')).toHaveTextContent('R$1,234.56');
    expect(screen.getByTestId('m')).toHaveAttribute('data-cents', '123456');
    await act(async () => {
      await i18n.changeLanguage('pt-BR');
    });
    expect(screen.getByTestId('m').textContent).toBe('R$ 1.234,56');
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });
});

describe('Countdown', () => {
  it('shows the server-clock countdown and the translated ended label', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-22T12:00:00Z'));
    resetServerClock();
    syncServerClock('2026-10-22T12:00:00Z');
    try {
      renderWithProviders(<Countdown endsAt="2026-10-22T12:01:30Z" label="Ends in" data-testid="cd" />);
      expect(screen.getByTestId('cd')).toHaveTextContent('01:30');
      expect(screen.getByTestId('cd')).not.toHaveClass('hot');
      act(() => void vi.advanceTimersByTime(40_000));
      expect(screen.getByTestId('cd')).toHaveClass('hot');
      act(() => void vi.advanceTimersByTime(60_000));
      expect(screen.getByTestId('cd')).toHaveTextContent('Ended');
    } finally {
      vi.useRealTimers();
      resetServerClock();
    }
  });

  it('calls onEnd once when a running countdown reaches zero', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-22T12:00:00Z'));
    resetServerClock();
    syncServerClock('2026-10-22T12:00:00Z');
    const onEnd = vi.fn();
    try {
      renderWithProviders(<Countdown endsAt="2026-10-22T12:00:02Z" variant="inline" onEnd={onEnd} />);
      act(() => void vi.advanceTimersByTime(5_000));
      expect(onEnd).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      resetServerClock();
    }
  });
});

describe('EmptyState / StatCard / KeyValueList / SectionHeader / StatusSeal', () => {
  it('EmptyState shows title, description and action', () => {
    renderWithProviders(<EmptyState title="Nothing" description="Try later" action={<button>Go</button>} data-testid="es" />);
    expect(screen.getByTestId('es')).toHaveTextContent('Nothing');
    expect(screen.getByText('Try later')).toBeInTheDocument();
    expect(screen.getByText('Go')).toBeInTheDocument();
  });

  it('StatCard renders label and value', () => {
    renderWithProviders(<StatCard label="Total" value="R$1.00" tone="dark" data-testid="sc" />);
    expect(screen.getByTestId('sc')).toHaveClass('stat', 'dark');
    expect(screen.getByTestId('sc')).toHaveTextContent('Total');
  });

  it('KeyValueList renders dt/dd pairs', () => {
    renderWithProviders(<KeyValueList items={[{ label: 'Seller', value: 'Carlos', 'data-testid': 'kv-seller' }]} data-testid="kv" />);
    expect(screen.getByText('Seller').tagName).toBe('DT');
    expect(screen.getByTestId('kv-seller').tagName).toBe('DD');
  });

  it('SectionHeader renders the gold label and the heading', () => {
    renderWithProviders(<SectionHeader label="Live now" title="Auctions" as="h1" data-testid="sh" />);
    expect(screen.getByText('Live now')).toHaveClass('label');
    expect(screen.getByRole('heading', { level: 1, name: 'Auctions' })).toBeInTheDocument();
  });

  it('StatusSeal exposes the tone', () => {
    renderWithProviders(<StatusSeal tone="bad" title="Tampered" description="From bid #3" data-testid="seal" />);
    expect(screen.getByTestId('seal')).toHaveClass('seal', 'bad');
    expect(screen.getByTestId('seal')).toHaveAttribute('data-tone', 'bad');
  });
});

describe('Tabs', () => {
  it('marks the selected tab and reports changes', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <Tabs
        value="live"
        onChange={onChange}
        items={[
          { id: 'live', label: 'Live', count: 3, 'data-testid': 't-live' },
          { id: 'ended', label: 'Ended', 'data-testid': 't-ended' },
        ]}
      />,
    );
    expect(screen.getByTestId('t-live')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('t-live')).toHaveTextContent('(3)');
    fireEvent.click(screen.getByTestId('t-ended'));
    expect(onChange).toHaveBeenCalledWith('ended');
  });
});

describe('Pagination', () => {
  it('builds a windowed page list', () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
  });

  it('hides itself with one page and navigates otherwise', () => {
    const onChange = vi.fn();
    const { rerender } = renderWithProviders(<Pagination page={1} total={5} pageSize={12} onChange={onChange} />);
    expect(screen.queryByTestId('pagination')).toBeNull();
    rerender(<Pagination page={2} total={36} pageSize={12} onChange={onChange} />);
    expect(screen.getByTestId('pagination-page-2')).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByTestId('pagination-next'));
    expect(onChange).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByTestId('pagination-prev'));
    expect(onChange).toHaveBeenCalledWith(1);
  });
});

describe('DataTable', () => {
  const columns = [
    { key: 'name', header: 'Name', render: (r: { id: number; name: string }) => r.name },
    { key: 'id', header: 'Id', align: 'right' as const, render: (r: { id: number }) => r.id },
  ];

  it('renders rows with row classes and test ids', () => {
    renderWithProviders(
      <DataTable
        columns={columns}
        rows={[{ id: 1, name: 'Alice' }]}
        rowKey={(r) => r.id}
        rowClassName={() => 'me'}
        rowTestId={(r) => `row-${r.id}`}
        data-testid="dt"
      />,
    );
    expect(screen.getByTestId('row-1')).toHaveClass('me');
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('shows the translated empty message and skeleton rows while loading', () => {
    const { rerender } = renderWithProviders(<DataTable columns={columns} rows={[]} rowKey={(r: { id: number }) => r.id} data-testid="dt" />);
    expect(screen.getByTestId('dt-empty')).toHaveTextContent('Nothing to show here.');
    rerender(<DataTable columns={columns} rows={[]} rowKey={(r: { id: number }) => r.id} loading data-testid="dt" />);
    expect(screen.getByTestId('dt')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('dt-empty')).toBeNull();
  });
});
