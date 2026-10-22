import { useEffect, useState, type HTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';

export interface StageProps extends HTMLAttributes<HTMLDivElement> {
  /** Item image URL; null/undefined/broken image shows a neutral fallback (BR-EXT-04). */
  src?: string | null;
  /** Accessible description of the image (usually the item title). */
  alt: string;
  size?: 'md' | 'sm';
}

/** Item image on the soft-gold stage of the design system. */
export function Stage({ src, alt, size = 'md', className, ...rest }: StageProps) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const showImage = !!src && !failed;
  return (
    <div className={cx('stage', size === 'sm' && 'sm', !showImage && 'fallback', className)} {...rest}>
      {showImage ? (
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span role="img" aria-label={t('a11y.itemImage', { title: alt })} data-testid="stage-fallback">
          {t('image.unavailable')}
        </span>
      )}
    </div>
  );
}
