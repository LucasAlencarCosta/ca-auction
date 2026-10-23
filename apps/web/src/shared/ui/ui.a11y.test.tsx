import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import { Countdown, Modal, Tabs, useToast } from '.';

describe('Tabs keyboard support', () => {
  function Harness() {
    const [value, setValue] = useState('a');
    return (
      <Tabs
        value={value}
        onChange={setValue}
        aria-label="Sections"
        items={[
          { id: 'a', label: 'A', 'data-testid': 'tab-a' },
          { id: 'b', label: 'B', 'data-testid': 'tab-b' },
          { id: 'c', label: 'C', 'data-testid': 'tab-c' },
        ]}
      />
    );
  }

  it('uses a roving tabindex and arrows/Home/End move focus and selection (wrapping)', async () => {
    renderWithProviders(<Harness />);
    expect(screen.getByTestId('tab-a')).toHaveAttribute('tabindex', '0');
    expect(screen.getByTestId('tab-b')).toHaveAttribute('tabindex', '-1');
    screen.getByTestId('tab-a').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByTestId('tab-b')).toHaveFocus();
    expect(screen.getByTestId('tab-b')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{End}');
    expect(screen.getByTestId('tab-c')).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByTestId('tab-a')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByTestId('tab-c')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(screen.getByTestId('tab-a')).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Modal focus management', () => {
  function Harness() {
    const [open, setOpen] = useState(false);
    const [renders, setRenders] = useState(0);
    return (
      <>
        <button onClick={() => setOpen(true)}>opener</button>
        <button onClick={() => setRenders((n) => n + 1)}>rerender {renders}</button>
        {/* inline onClose: a new function on every render must not steal focus again */}
        <Modal open={open} onClose={() => setOpen(false)} title="Dialog" actions={<button>ok</button>}>
          <input aria-label="name" />
        </Modal>
      </>
    );
  }

  it('moves focus in, keeps it there across re-renders, closes with Escape and restores focus to the opener', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByText('opener'));
    const input = screen.getByLabelText('name');
    expect(input).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
    await userEvent.type(input, 'abc');
    expect(input).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('opener')).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('traps Tab and Shift+Tab inside the dialog', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByText('opener'));
    const dialog = screen.getByRole('dialog');
    for (let i = 0; i < 5; i++) {
      await userEvent.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await userEvent.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});

describe('Toast live region', () => {
  function Trigger() {
    const toast = useToast();
    return (
      <>
        <button onClick={() => toast.success('Saved')}>ok</button>
        <button onClick={() => toast.error('Failed')}>bad</button>
      </>
    );
  }

  it('keeps one always-mounted polite region; errors are alerts, others status', () => {
    renderWithProviders(<Trigger />);
    const region = screen.getByTestId('toast-region');
    expect(region).toHaveAttribute('aria-live', 'polite');
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByText('bad'));
    const [success, error] = screen.getAllByTestId('toast');
    expect(success).toHaveAttribute('role', 'status');
    expect(error).toHaveAttribute('role', 'alert');
  });

  it('pauses auto-dismiss while hovered (WCAG 2.2.1)', () => {
    vi.useFakeTimers();
    try {
      renderWithProviders(<Trigger />);
      fireEvent.click(screen.getByText('ok'));
      const toast = screen.getByTestId('toast');
      fireEvent.mouseEnter(toast);
      act(() => void vi.advanceTimersByTime(20_000));
      expect(screen.getByTestId('toast')).toBeInTheDocument();
      fireEvent.mouseLeave(toast);
      act(() => void vi.advanceTimersByTime(5_100));
      expect(screen.queryByTestId('toast')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Countdown announcements', () => {
  it('does not announce per second; announces the last minute and the end politely', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2030-01-01T00:00:00Z'));
      const endsAt = new Date('2030-01-01T00:01:05Z').toISOString();
      renderWithProviders(<Countdown endsAt={endsAt} data-testid="cd" />);
      const announcer = screen.getByTestId('countdown-announcer');
      expect(announcer).toHaveAttribute('aria-live', 'polite');
      expect(announcer).toHaveTextContent('');
      expect(screen.getByRole('timer')).toHaveAttribute('aria-live', 'off');
      act(() => void vi.advanceTimersByTime(10_000));
      expect(announcer).toHaveTextContent('Less than one minute left.');
      act(() => void vi.advanceTimersByTime(60_000));
      expect(announcer).toHaveTextContent('The auction has ended.');
    } finally {
      vi.useRealTimers();
    }
  });
});
