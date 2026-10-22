import { forwardRef, useEffect, useState, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { useLocale } from '../i18n/useLocale';
import { cx } from '../lib/cx';
import { currencySymbol, parseMoneyInput } from '../lib/money';

/** `invalid` is injected by <FormField> when the field has an error. */
interface Invalid {
  invalid?: boolean;
}

export type InputProps = InputHTMLAttributes<HTMLInputElement> & Invalid;
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ invalid, className, ...rest }, ref) {
  return <input ref={ref} className={cx('input', invalid && 'err', className)} {...rest} />;
});

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & Invalid;
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ invalid, className, ...rest }, ref) {
  return <select ref={ref} className={cx('input', invalid && 'err', className)} {...rest} />;
});

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & Invalid;
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ invalid, className, ...rest }, ref) {
  return <textarea ref={ref} className={cx('input', invalid && 'err', className)} {...rest} />;
});

export interface MoneyInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type' | 'defaultValue'> {
  /** Controlled value in integer cents (null = empty or not parseable yet). */
  valueCents: number | null;
  onChangeCents: (cents: number | null) => void;
}

/** Money text field: the user types "1.234,56" or "1234.56"; the parent receives integer cents. */
export function MoneyInput({ valueCents, onChangeCents, invalid, className, ...rest }: MoneyInputProps) {
  const locale = useLocale();
  const [text, setText] = useState(() => (valueCents == null ? '' : (valueCents / 100).toFixed(2)));
  // keep in sync when the parent changes the value (e.g. quick-bid buttons) but not while the typed text already maps to it
  useEffect(() => {
    if (valueCents == null) return;
    setText((current) => (parseMoneyInput(current) === valueCents ? current : (valueCents / 100).toFixed(2)));
  }, [valueCents]);
  return (
    <div className={cx('input', 'money', invalid && 'err', className)}>
      <span className="cur" aria-hidden="true">
        {currencySymbol(locale)}
      </span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          setText(e.target.value);
          onChangeCents(e.target.value.trim() === '' ? null : parseMoneyInput(e.target.value));
        }}
        {...rest}
      />
    </div>
  );
}
