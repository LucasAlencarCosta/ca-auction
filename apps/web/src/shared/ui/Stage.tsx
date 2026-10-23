import { useEffect, useState, type HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';

export interface StageProps extends HTMLAttributes<HTMLDivElement> {
  /** Item image URL; null/undefined/broken image shows a neutral fallback (BR-EXT-04). */
  src?: string | null;
  /** Accessible description of the image (usually the item title). */
  alt: string;
  size?: 'md' | 'sm';
  /** Above-the-fold image (hero, room): loads eagerly with high priority. Everything else is lazy-loaded. */
  priority?: boolean;
}

// React 18 has no `fetchPriority` prop: the lowercase DOM attribute is what the browser reads
const PRIORITY_HINT = { fetchpriority: 'high' } as Record<string, string>;

/** Item image on the soft-gold stage of the design system. */
export function Stage({ src, alt, size = 'md', priority = false, className, ...rest }: StageProps) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const showImage = !!src && !failed;
  return (
    <div className={cx('stage', size === 'sm' && 'sm', !showImage && 'fallback', className)} {...rest}>
      {showImage ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          {...(priority ? PRIORITY_HINT : {})}
          onError={() => setFailed(true)}
        />
      ) : (
        <span role="img" aria-label={t('a11y.itemImage', { title: alt })} data-testid="stage-fallback">
          {t('image.unavailable')}
        </span>
      )}
    </div>
  );
}
