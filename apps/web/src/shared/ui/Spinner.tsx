import { useTranslation } from 'react-i18next';
import { cx } from '../lib/cx';

export interface SpinnerProps {
  size?: 'sm' | 'lg';
  /** Accessible label; defaults to the translated "Loading". */
  label?: string;
  className?: string;
  'data-testid'?: string;
}

export function Spinner({ size = 'sm', label, className, ...rest }: SpinnerProps) {
  const { t } = useTranslation();
  return (
    <span role="status" className={className} {...rest}>
      <span className={cx('spinner', size === 'lg' && 'lg')} aria-hidden="true" />
      <span className="sr-only">{label ?? t('a11y.loading')}</span>
    </span>
  );
}
