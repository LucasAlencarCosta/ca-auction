import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useDialogBehavior } from '../lib/useDialogBehavior';
import { Button, type ButtonVariant } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children?: ReactNode;
  /** Footer actions; rendered right-aligned. */
  actions?: ReactNode;
  /** Prevents closing with Escape / backdrop click (e.g. while saving). */
  dismissible?: boolean;
  'data-testid'?: string;
}

export function Modal({ open, onClose, title, children, actions, dismissible = true, 'data-testid': testId }: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // Escape only closes when dismissible; focus trap, scroll lock and focus restore always apply (WCAG 2.1.2, 2.4.3)
  useDialogBehavior(dialogRef, { active: open, onEscape: dismissible ? onClose : undefined });

  if (!open) return null;
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose();
      }}
    >
      <div ref={dialogRef} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-testid={testId}>
        <h3 id={titleId}>{title}</h3>
        <div>{children}</div>
        {actions && <div className="actions-row">{actions}</div>}
      </div>
    </div>,
    document.body,
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  message?: ReactNode;
  /** Defaults to the translated "Confirm". */
  confirmLabel?: ReactNode;
  /** Defaults to the translated "Cancel". */
  cancelLabel?: ReactNode;
  confirmVariant?: ButtonVariant;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  'data-testid'?: string;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  confirmVariant = 'dark',
  loading,
  onConfirm,
  onCancel,
  'data-testid': testId,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const base = testId ?? 'confirm-dialog';
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      dismissible={!loading}
      data-testid={testId}
      actions={
        <>
          <Button variant="outline" onClick={onCancel} disabled={loading} data-testid={`${base}-cancel`}>
            {cancelLabel ?? t('buttons.cancel')}
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} loading={loading} data-autofocus data-testid={`${base}-confirm`}>
            {confirmLabel ?? t('buttons.confirm')}
          </Button>
        </>
      }
    >
      {message}
    </Modal>
  );
}
