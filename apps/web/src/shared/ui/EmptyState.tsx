import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export interface EmptyStateProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action, className, ...rest }: EmptyStateProps) {
  return (
    <div className={cx('empty', className)} {...rest}>
      {icon && (
        <div className="ico" aria-hidden="true">
          {icon}
        </div>
      )}
      <h3>{title}</h3>
      {description && <p className="muted mt8">{description}</p>}
      {action && <div className="mt16">{action}</div>}
    </div>
  );
}
