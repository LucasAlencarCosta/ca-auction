import { useTranslation } from 'react-i18next';

export type NewLotStep = 1 | 2 | 3;

const STEP_KEYS = ['search', 'conditions', 'review'] as const;

const bubble = (active: boolean) =>
  ({
    width: 26,
    height: 26,
    borderRadius: '50%',
    display: 'grid',
    placeItems: 'center',
    fontSize: 12,
    fontWeight: 700,
    flex: 'none',
    background: active ? 'var(--ink)' : 'var(--sand)',
    color: active ? 'var(--gold-2)' : 'var(--muted)',
  }) as const;

/** 3-step indicator of the new-lot flow: search -> conditions -> review (design screens 17-20). */
export function NewLotSteps({ current }: { current: NewLotStep }) {
  const { t } = useTranslation('auctions');
  return (
    <ol
      className="row mt24"
      style={{ gap: 0, listStyle: 'none', padding: 0, margin: '24px 0 0' }}
      aria-label={t('newLot.steps.label')}
      data-testid="auctions-new-lot-steps"
    >
      {STEP_KEYS.map((key, i) => {
        const n = (i + 1) as NewLotStep;
        const reached = n <= current;
        return (
          <li
            key={key}
            className="row grow"
            aria-current={n === current ? 'step' : undefined}
            data-testid={`auctions-new-lot-step-${key}`}
            data-state={n < current ? 'done' : n === current ? 'current' : 'todo'}
            style={{ gap: 10, paddingBottom: 12, minWidth: 0, borderBottom: n < 3 ? `2px solid ${n < current ? 'var(--gold)' : 'var(--line)'}` : undefined }}
          >
            <span style={bubble(reached)}>{n}</span>
            <b style={{ color: reached ? 'var(--ink)' : 'var(--muted)', fontSize: 13 }}>{t(`newLot.steps.${key}`)}</b>
          </li>
        );
      })}
    </ol>
  );
}
