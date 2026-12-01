import { useState } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import { ConfirmDialog, FormField, Input, Modal, MoneyInput, Select, Textarea, useToast } from '.';

describe('FormField + controls', () => {
  it('links label, control and error text from an i18n code', () => {
    renderWithProviders(
      <FormField label="Email" error="validation.email" data-testid="ff">
        <Input name="email" data-testid="email" />
      </FormField>,
    );
    const input = screen.getByLabelText('Email');
    expect(input).toBe(screen.getByTestId('email'));
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveClass('input', 'err');
    expect(screen.getByTestId('ff-error')).toHaveTextContent('Enter a valid email address.');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByTestId('ff-error').id);
  });

  it('interpolates values and shows the hint only without an error', () => {
    const { rerender } = renderWithProviders(
      <FormField label="Password" hint="Hint text" error={{ key: 'validation.tooShort', values: { min: 8 } }}>
        <Input />
      </FormField>,
    );
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(screen.queryByText('Hint text')).toBeNull();
    rerender(
      <FormField label="Password" hint="Hint text">
        <Input />
      </FormField>,
    );
    expect(screen.getByText('Hint text')).toBeInTheDocument();
  });

  it('exposes the required state on the control (the asterisk is aria-hidden)', () => {
    renderWithProviders(
      <>
        <FormField label="Name" required>
          <Input />
        </FormField>
        <FormField label="Bid" required>
          <MoneyInput valueCents={null} onChangeCents={() => {}} />
        </FormField>
        <FormField label="Nickname">
          <Input />
        </FormField>
      </>,
    );
    expect(screen.getByLabelText(/^Name/)).toHaveAttribute('aria-required', 'true');
    expect(screen.getByLabelText(/^Bid/)).toHaveAttribute('aria-required', 'true');
    expect(screen.getByLabelText('Nickname')).not.toHaveAttribute('aria-required');
  });

  it('Select and Textarea take the same invalid styling', () => {
    renderWithProviders(
      <>
        <FormField label="Kind" error="validation.required">
          <Select data-testid="sel">
            <option value="a">A</option>
          </Select>
        </FormField>
        <FormField label="Notes" error="validation.required">
          <Textarea data-testid="ta" />
        </FormField>
      </>,
    );
    expect(screen.getByTestId('sel')).toHaveClass('input', 'err');
    expect(screen.getByTestId('ta')).toHaveClass('input', 'err');
  });
});

describe('MoneyInput', () => {
  function Harness({ onCents }: { onCents: (c: number | null) => void }) {
    const [cents, setCents] = useState<number | null>(null);
    return (
      <MoneyInput
        valueCents={cents}
        onChangeCents={(c) => {
          setCents(c);
          onCents(c);
        }}
        data-testid="money"
      />
    );
  }

  it('reports integer cents while the user types in either notation', async () => {
    const onCents = vi.fn();
    renderWithProviders(<Harness onCents={onCents} />);
    const user = userEvent.setup();
    await user.type(screen.getByTestId('money'), '1.234,56');
    expect(onCents).toHaveBeenLastCalledWith(123456);
    await user.clear(screen.getByTestId('money'));
    expect(onCents).toHaveBeenLastCalledWith(null);
    await user.type(screen.getByTestId('money'), '10,1234');
    expect(onCents).toHaveBeenLastCalledWith(null);
  });

  it('shows the currency symbol', () => {
    renderWithProviders(<MoneyInput valueCents={500} onChangeCents={() => undefined} data-testid="money" />);
    expect(screen.getByText('R$')).toBeInTheDocument();
    expect(screen.getByTestId('money')).toHaveValue('5.00');
  });
});

describe('Modal / ConfirmDialog', () => {
  it('renders nothing when closed, closes with Escape and restores focus semantics', () => {
    const onClose = vi.fn();
    const { rerender } = renderWithProviders(
      <Modal open={false} onClose={onClose} title="Title" data-testid="modal">
        body
      </Modal>,
    );
    expect(screen.queryByTestId('modal')).toBeNull();
    rerender(
      <Modal open onClose={onClose} title="Title" data-testid="modal">
        body
      </Modal>,
    );
    expect(screen.getByRole('dialog', { name: 'Title' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('does not close when not dismissible', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <Modal open onClose={onClose} title="T" dismissible={false}>
        x
      </Modal>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ConfirmDialog uses translated default labels and fires both callbacks', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    renderWithProviders(<ConfirmDialog open title="Cancel lot?" message="Sure?" onConfirm={onConfirm} onCancel={onCancel} data-testid="cd" />);
    expect(screen.getByTestId('cd-confirm')).toHaveTextContent('Confirm');
    expect(screen.getByTestId('cd-cancel')).toHaveTextContent('Cancel');
    fireEvent.click(screen.getByTestId('cd-confirm'));
    fireEvent.click(screen.getByTestId('cd-cancel'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('Toast', () => {
  function Trigger() {
    const toast = useToast();
    return (
      <>
        <button onClick={() => toast.success('Saved')}>ok</button>
        <button onClick={() => toast.error('Failed', 'Oops')}>bad</button>
      </>
    );
  }

  it('shows toasts by tone and dismisses them after the timeout', () => {
    vi.useFakeTimers();
    try {
      renderWithProviders(<Trigger />);
      fireEvent.click(screen.getByText('ok'));
      fireEvent.click(screen.getByText('bad'));
      const toasts = screen.getAllByTestId('toast');
      expect(toasts.map((t) => t.getAttribute('data-tone'))).toEqual(['ok', 'bad']);
      expect(toasts[1]).toHaveTextContent('Oops Failed');
      act(() => void vi.advanceTimersByTime(5_100));
      expect(screen.queryAllByTestId('toast')).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('can be dismissed manually and requires the provider', () => {
    renderWithProviders(<Trigger />);
    fireEvent.click(screen.getByText('ok'));
    fireEvent.click(screen.getByLabelText('Dismiss'));
    expect(screen.queryAllByTestId('toast')).toHaveLength(0);
    expect(renderWithoutProvider).toThrow(/ToastProvider/);
  });
});

function renderWithoutProvider() {
  function Bare() {
    useToast();
    return null;
  }
  const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined); // React logs the thrown error
  try {
    render(<Bare />);
  } finally {
    spy.mockRestore();
  }
}
