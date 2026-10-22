import type { CSSProperties, HTMLAttributes } from 'react';
import { cx } from '../lib/cx';

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
}

/** Loading placeholder block. Decorative: pair it with an aria-busy region. */
export function Skeleton({ width = '100%', height = 16, className, style, ...rest }: SkeletonProps) {
  return <div className={cx('skeleton', className)} style={{ width, height, ...style }} aria-hidden="true" {...rest} />;
}
