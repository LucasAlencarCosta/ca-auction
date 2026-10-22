import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCountdown } from '../lib/format';
import { useCountdown } from '../lib/serverClock';
import { cx } from '../lib/cx';

export interface CountdownProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** ISO end instant. The countdown follows the SERVER clock (BR-TIME-04). */
  endsAt: string | null | undefined;
  /** Caption above the digits (already translated). */
  label?: ReactNode;
  /** Extra content on the right of the digits, e.g. an "extended" badge. */
  badge?: ReactNode;
  /** Below this many ms left the digits turn red. */
  hotBelowMs?: number;
  /** `box` = dark timer from the design; `inline` = plain text. */
  variant?: 'box' | 'inline';
  /** Called once when a running countdown reaches zero. */
  onEnd?: () => void;
}

export function Countdown({ endsAt, label, badge, hotBelowMs = 60_000, variant = 'box', onEnd, className, ...rest }: CountdownProps) {
  const { t } = useTranslation();
  const remaining = useCountdown(endsAt);
  const ended = remaining <= 0;
  const text = ended ? t('formats.countdownEnded') : formatCountdown(remaining);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (!ended) wasRunning.current = true;
    else if (wasRunning.current) {
      wasRunning.current = false;
      onEndRef.current?.();
    }
  }, [ended]);
  if (variant === 'inline') {
    return (
      <span className={className} data-remaining-ms={remaining} data-ended={ended} {...rest}>
        {text}
      </span>
    );
  }
  return (
    <div className={cx('timer', !ended && remaining < hotBelowMs && 'hot', className)} data-remaining-ms={remaining} data-ended={ended} {...rest}>
      <div>
        {label && <small>{label}</small>}
        <span className="digits" data-ended={ended} aria-live="off">
          {text}
        </span>
      </div>
      {badge}
    </div>
  );
}
