import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, NativeSelect } from '@/components/ui';
import {
  DAY_HOURS,
  hourShift,
  hoursInRange,
  peakHour,
  rotateHours,
  shareInHours,
  wrapHour,
  type PlayHours,
} from '@/engine/activityHours';
import { sum } from '@/engine/math';
import { useTimeFormat, timeZoneFor } from '@/lib/timeFormat';
import { formatTimeOfDay } from '@/lib/timestamp';
import { useNow } from '@/lib/useNow';
import { BarChart } from './BarChart';
import { usePlayHours } from './playHours';

function clock(hour: number, minute: number, timeZone: 'UTC' | undefined): string {
  return timeZone === 'UTC'
    ? formatTimeOfDay(new Date(Date.UTC(2000, 0, 1, hour, minute)), 'UTC')
    : formatTimeOfDay(new Date(2000, 0, 1, hour, minute));
}

const HOURS = Array.from({ length: DAY_HOURS }, (_, hour) => hour);

function PlayHoursEditor({
  value,
  binOf,
  label,
  onSave,
  onClear,
  onClose,
}: {
  value: PlayHours | null;
  binOf: (localHour: number) => number;
  label: (bin: number) => string;
  onSave: (hours: PlayHours) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [start, setStart] = useState(value?.start ?? 19);
  const [end, setEnd] = useState(value?.end ?? 23);
  const invalid = start === end;
  const options = HOURS.map((hour) => (
    <option key={hour} value={hour}>
      {label(binOf(hour))}
    </option>
  ));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-text">
      <label className="flex items-center gap-2">
        {t('placeInfo.system.playHoursFrom')}
        <NativeSelect size="sm" value={start} onChange={(e) => setStart(Number(e.target.value))}>
          {options}
        </NativeSelect>
      </label>
      <label className="flex items-center gap-2">
        {t('placeInfo.system.playHoursTo')}
        <NativeSelect size="sm" value={end} onChange={(e) => setEnd(Number(e.target.value))}>
          {options}
        </NativeSelect>
      </label>
      <Button
        size="sm"
        variant="primary"
        disabled={invalid}
        onClick={() => {
          onSave({ start, end });
          onClose();
        }}
      >
        {t('placeInfo.system.playHoursSave')}
      </Button>
      <Button size="sm" onClick={onClose}>
        {t('placeInfo.system.playHoursCancel')}
      </Button>
      {value && (
        <Button
          size="sm"
          onClick={() => {
            onClear();
            onClose();
          }}
        >
          {t('placeInfo.system.playHoursClear')}
        </Button>
      )}
      {invalid && (
        <p role="alert" className="w-full text-danger">
          {t('placeInfo.system.playHoursInvalid')}
        </p>
      )}
    </div>
  );
}

export function ActivityByHour({ hourOfDay }: { hourOfDay: readonly number[] }) {
  const { t } = useTranslation();
  const now = useNow();
  const format = useTimeFormat((state) => state.value);
  const playHours = usePlayHours((state) => state.value);
  const [editing, setEditing] = useState(false);
  const timeZone = timeZoneFor(format);

  const localOffset = -new Date(now).getTimezoneOffset();
  const offset = format === 'eve' ? 0 : localOffset;
  const { counts, startMinute } = rotateHours(hourOfDay, offset);
  const binOf = (localHour: number) =>
    wrapHour(localHour - hourShift(localOffset) + hourShift(offset));
  const label = (bin: number) => clock(bin, startMinute, timeZone);
  const total = sum(counts);
  const marked =
    playHours && total > 0
      ? hoursInRange({ start: binOf(playHours.start), end: binOf(playHours.end) })
      : undefined;
  const clockName = t(
    format === 'eve' ? 'placeInfo.system.clockEve' : 'placeInfo.system.clockLocal'
  );
  const share = marked ? shareInHours(counts, marked) : null;
  const range = playHours
    ? t('placeInfo.system.playHoursRange', {
        start: label(binOf(playHours.start)),
        end: label(binOf(playHours.end)),
      })
    : '';
  const chartLabel = t('placeInfo.system.hourOfDayLabel', { count: total, clock: clockName });

  return (
    <div>
      <p className="mb-1.5 text-[0.6875rem] text-text-dim">
        {t('placeInfo.system.hourOfDayTitle', { clock: clockName })}
      </p>
      <BarChart
        counts={counts}
        label={
          share && total > 0
            ? t('placeInfo.system.hourOfDayLabelShare', {
                label: chartLabel,
                share: share.share,
                range,
              })
            : chartLabel
        }
        startLabel={label(0)}
        endLabel={label(DAY_HOURS - 1)}
        current={wrapHour(new Date(now).getUTCHours() + hourShift(offset))}
        marked={marked}
      />
      <div className="mt-2 space-y-1 text-xs text-text-dim">
        {total === 0 && <p>{t('placeInfo.system.noKills')}</p>}
        {share && total > 0 && (
          <p className="text-text">
            {t('placeInfo.system.playHoursShare', {
              range,
              share: share.share,
              peak: label(peakHour(counts)),
            })}
          </p>
        )}
        {editing ? (
          <PlayHoursEditor
            value={playHours}
            binOf={binOf}
            label={label}
            onSave={(hours) => void usePlayHours.getState().setValue(hours)}
            onClear={() => void usePlayHours.getState().setValue(null)}
            onClose={() => setEditing(false)}
          />
        ) : (
          <p>
            {playHours && total === 0 && (
              <span>{t('placeInfo.system.playHoursSet', { range })} · </span>
            )}
            <Button size="sm" onClick={() => setEditing(true)}>
              {playHours
                ? t('placeInfo.system.playHoursChange')
                : t('placeInfo.system.playHoursSetLink')}
            </Button>
          </p>
        )}
      </div>
    </div>
  );
}
