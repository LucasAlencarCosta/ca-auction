import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export interface SectionHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Small letterspaced gold label above the title. */
  label?: ReactNode;
  title: ReactNode;
  /** Heading level of the title (visual size stays the same). */
  as?: 'h1' | 'h2' | 'h3';
  action?: ReactNode;
}

export function SectionHeader({ label, title, as: Heading = 'h2', action, className, ...rest }: SectionHeaderProps) {
  return (
    <div className={cx('section-head', className)} {...rest}>
      <div>
        {label && <div className="label">{label}</div>}
        <Heading className={label ? 'mt8' : undefined}>{title}</Heading>
      </div>
      {action}
    </div>
  );
}
