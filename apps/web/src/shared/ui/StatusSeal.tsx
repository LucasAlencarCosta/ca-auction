import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export interface StatusSealProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  tone: 'ok' | 'bad';
  title: ReactNode;
  description?: ReactNode;
}

/** Big verdict seal (e.g. audit "Intact" / "Tampered"). */
export function StatusSeal({ tone, title, description, className, ...rest }: StatusSealProps) {
  return (
    <div className={cx('seal', tone, className)} role="status" data-tone={tone} {...rest}>
      <div className="ic" aria-hidden="true">
        {tone === 'ok' ? '✓' : '✕'}
      </div>
      <div>
        <b>{title}</b>
        {description && <div className="hint">{description}</div>}
      </div>
    </div>
  );
}
