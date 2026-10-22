import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export interface StatCardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  label: ReactNode;
  value: ReactNode;
  tone?: 'default' | 'dark';
  hint?: ReactNode;
}

export function StatCard({ label, value, tone = 'default', hint, className, ...rest }: StatCardProps) {
  return (
    <div className={cx('stat', tone === 'dark' && 'dark', className)} {...rest}>
      <small>{label}</small>
      <div className="v">{value}</div>
      {hint && <div className="hint mt8">{hint}</div>}
    </div>
  );
}
