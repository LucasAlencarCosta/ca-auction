import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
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
  // Screen readers do NOT get a per-second live update (aria-live="off" on the digits). They get two polite announcements:
  // when the last minute starts and when the countdown ends (timer-critical moments only).
  const hot = !ended && remaining < hotBelowMs;
  const [announcement, setAnnouncement] = useState('');
  const phase = useRef<'init' | 'running' | 'hot' | 'ended'>('init');
  useEffect(() => {
    if (variant === 'inline') return;
    const prev = phase.current;
    const next = ended ? 'ended' : hot ? 'hot' : 'running';
    phase.current = next;
    if (prev === 'init') return; // never announce what was already true when the page opened
    if (next === 'hot' && prev === 'running') setAnnouncement(t('a11y.countdownLastMinute'));
    else if (next === 'ended' && prev !== 'ended') setAnnouncement(t('a11y.countdownEnded'));
  }, [ended, hot, variant, t]);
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
        <span className="digits" data-ended={ended} role="timer" aria-live="off">
          {text}
        </span>
      </div>
      {badge}
      <span className="sr-only" role="status" aria-live="polite" data-testid="countdown-announcer">
        {announcement}
      </span>
    </div>
  );
}
