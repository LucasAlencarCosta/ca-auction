import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';

/** An error shown under a field: an i18n key (default namespace `common`) with optional interpolation values. */
export type FieldError = string | { key: string; values?: Record<string, unknown> };

export interface FormFieldProps {
  label: ReactNode;
  /** Exactly one control (Input, Select, Textarea, MoneyInput...). It receives id / aria props automatically. */
  children: ReactElement;
  error?: FieldError | null;
  hint?: ReactNode;
  required?: boolean;
  className?: string;
  'data-testid'?: string;
}

export function FormField({ label, children, error, hint, required, className, 'data-testid': testId }: FormFieldProps) {
  const { t } = useTranslation();
  const autoId = useId();
  const childProps = (isValidElement(children) ? children.props : {}) as { id?: string };
  const id = childProps.id ?? autoId;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const errorText = error ? (typeof error === 'string' ? t(error) : t(error.key, error.values)) : null;
  const describedBy = [errorText ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cx('field', className)} data-testid={testId}>
      <label htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {/* the asterisk is decorative (aria-hidden), so the required state is exposed to assistive tech on the control itself */}
      {cloneElement(children, { id, 'aria-invalid': errorText ? true : undefined, 'aria-required': required || undefined, 'aria-describedby': describedBy, invalid: !!errorText } as object)}
      {hint && !errorText && (
        <span id={hintId} className="hint">
          {hint}
        </span>
      )}
      {errorText && (
        <span id={errorId} className="hint err" role="alert" data-testid={testId ? `${testId}-error` : undefined}>
          {errorText}
        </span>
      )}
    </div>
  );
}
