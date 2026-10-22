import type { HTMLAttributes } from 'react';
import { cx } from '../lib/cx';

export type ChipTone = 'default' | 'live' | 'ok' | 'warn' | 'bad' | 'dark';

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
}

export function Chip({ tone = 'default', className, children, ...rest }: ChipProps) {
  return (
    <span className={cx('chip', tone !== 'default' && tone, className)} {...rest}>
      {children}
    </span>
  );
}
