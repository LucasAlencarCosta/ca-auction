import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/shared/i18n';
import type { FieldErrors } from '@/shared/lib/validation';
import { FormField, Input, MoneyInput, Textarea, type FieldError } from '@/shared/ui';
import {
  MIN_DURATION_MINUTES,
  formatLotDuration,
  gmtOffsetLabel,
  localTimeZone,
  resolveEndMs,
  resolveStartMs,
  type LotConditions,
} from '../../api/lotCreateTime';
import { SegmentedControl } from './SegmentedControl';

export interface LotConditionsFormProps {
  values: LotConditions;
  onChange: (values: LotConditions) => void;
  errors: FieldErrors;
  /** Server-clock "now" in ms: base of the duration shown for immediate lots. */
  nowMs: number;
}

/** Step 2 of the new-lot flow: price, increment, start mode, schedule, end and description (BR-LOT-02..04). */
export function LotConditionsForm({ values, onChange, errors, nowMs }: LotConditionsFormProps) {
  const { t } = useTranslation('auctions');
  const locale = useLocale();
  const set = (patch: Partial<LotConditions>) => onChange({ ...values, ...patch });
  const scheduled = values.startMode === 'SCHEDULED';

  const startMs = resolveStartMs(values, nowMs);
  const endMs = resolveEndMs(values);
  const durationMs = startMs != null && endMs != null ? endMs - startMs : null;
  const zone = localTimeZone();

  return (
    <div data-testid="auctions-new-lot-form">
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <FormField
          label={t('newLot.fields.startingBid')}
          error={errors.startingBidCents}
          className="grow"
          required
          data-testid="auctions-new-lot-starting-bid-field"
        >
          <MoneyInput
            valueCents={values.startingBidCents}
            onChangeCents={(startingBidCents) => set({ startingBidCents })}
            placeholder="0,00"
            data-testid="auctions-new-lot-starting-bid"
          />
        </FormField>
        <FormField
          label={t('newLot.fields.minIncrement')}
          error={errors.minIncrementCents}
          className="grow"
          required
          data-testid="auctions-new-lot-min-increment-field"
        >
          <MoneyInput
            valueCents={values.minIncrementCents}
            onChangeCents={(minIncrementCents) => set({ minIncrementCents })}
            placeholder="0,00"
            data-testid="auctions-new-lot-min-increment"
          />
        </FormField>
      </div>

      <div className="field">
        <label>{t('newLot.fields.startMode')}</label>
        <SegmentedControl
          aria-label={t('newLot.fields.startMode')}
          value={values.startMode}
          onChange={(startMode) => set({ startMode })}
          options={[
            { value: 'NOW', label: t('newLot.startMode.now'), 'data-testid': 'auctions-new-lot-start-now' },
            { value: 'SCHEDULED', label: t('newLot.startMode.scheduled'), 'data-testid': 'auctions-new-lot-start-scheduled' },
          ]}
          data-testid="auctions-new-lot-start-mode"
        />
        <span className="hint">{scheduled ? t('newLot.startMode.scheduledHint') : t('newLot.startMode.nowHint')}</span>
      </div>

      {scheduled && (
        <DateTimeFields
          idPrefix="auctions-new-lot-start"
          dateLabel={t('newLot.fields.startDate')}
          timeLabel={t('newLot.fields.startTime')}
          date={values.startDate}
          time={values.startTime}
          onDate={(startDate) => set({ startDate })}
          onTime={(startTime) => set({ startTime })}
          error={errors.startsAt}
          errorTestId="auctions-new-lot-starts-at-error"
        />
      )}

      <DateTimeFields
        idPrefix="auctions-new-lot-end"
        dateLabel={t('newLot.fields.endDate')}
        timeLabel={t('newLot.fields.endTime')}
        date={values.endDate}
        time={values.endTime}
        onDate={(endDate) => set({ endDate })}
        onTime={(endTime) => set({ endTime })}
        error={errors.endsAt}
        errorTestId="auctions-new-lot-ends-at-error"
      />

      <div className="hint" data-testid="auctions-new-lot-duration">
        {durationMs != null && durationMs > 0
          ? t('newLot.duration', { duration: formatLotDuration(t, durationMs) })
          : t('newLot.durationUnknown', { minutes: MIN_DURATION_MINUTES })}
      </div>
      <div className="hint mb16" data-testid="auctions-new-lot-timezone-note">
        {t('newLot.timezoneNote', { timeZone: zone, offset: gmtOffsetLabel(endMs ?? nowMs, locale) })}
      </div>

      <FormField
        label={t('newLot.fields.description')}
        error={errors.description}
        hint={t('newLot.fields.descriptionHint')}
        data-testid="auctions-new-lot-description-field"
      >
        <Textarea
          rows={3}
          maxLength={1100}
          value={values.description}
          onChange={(e) => set({ description: e.target.value })}
          placeholder={t('newLot.fields.descriptionPlaceholder')}
          data-testid="auctions-new-lot-description"
        />
      </FormField>
    </div>
  );
}

interface DateTimeFieldsProps {
  idPrefix: string;
  dateLabel: string;
  timeLabel: string;
  date: string;
  time: string;
  onDate: (value: string) => void;
  onTime: (value: string) => void;
  error?: FieldError;
  errorTestId: string;
}

/** A date input and a time input sharing ONE error line below them (the rule involves both, e.g. "end after start"). */
function DateTimeFields({ idPrefix, dateLabel, timeLabel, date, time, onDate, onTime, error, errorTestId }: DateTimeFieldsProps) {
  const { t } = useTranslation();
  const errorId = useId();
  const text = error ? (typeof error === 'string' ? t(error) : t(error.key, error.values)) : null;
  const aria = { 'aria-invalid': text ? true : undefined, 'aria-describedby': text ? errorId : undefined, invalid: !!text };
  return (
    <>
      <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: text ? 0 : undefined }}>
        <div className="field grow" style={text ? { marginBottom: 8 } : undefined}>
          <label htmlFor={`${idPrefix}-date`}>
            {dateLabel}
            <span aria-hidden="true"> *</span>
          </label>
          <Input id={`${idPrefix}-date`} type="date" value={date} onChange={(e) => onDate(e.target.value)} data-testid={`${idPrefix}-date`} {...aria} />
        </div>
        <div className="field grow" style={text ? { marginBottom: 8 } : undefined}>
          <label htmlFor={`${idPrefix}-time`}>
            {timeLabel}
            <span aria-hidden="true"> *</span>
          </label>
          <Input id={`${idPrefix}-time`} type="time" value={time} onChange={(e) => onTime(e.target.value)} data-testid={`${idPrefix}-time`} {...aria} />
        </div>
      </div>
      {text && (
        <div id={errorId} className="hint err" role="alert" style={{ margin: '0 0 8px' }} data-testid={errorTestId}>
          {text}
        </div>
      )}
    </>
  );
}
