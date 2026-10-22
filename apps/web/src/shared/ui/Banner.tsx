import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../lib/cx';

export type BannerTone = 'ok' | 'warn' | 'bad' | 'info';

export interface BannerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: BannerTone;
  title?: ReactNode;
  /** Optional action (e.g. a retry button) shown after the message. */
  action?: ReactNode;
}

export function Banner({ tone = 'info', title, action, className, children, ...rest }: BannerProps) {
  return (
    <div className={cx('banner', tone, className)} role={tone === 'bad' || tone === 'warn' ? 'alert' : 'status'} {...rest}>
      <div className="grow">
        {title && <b>{title}</b>}
        {children}
      </div>
      {action}
    </div>
  );
}
