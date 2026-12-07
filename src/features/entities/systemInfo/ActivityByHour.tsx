import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, NativeSelect } from '@/components/ui';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import * as Icon from '@/components/ui/icons';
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
  onClear,
}: {
  value: PlayHours | null;
  binOf: (localHour: number) => number;
  label: (bin: number) => string;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const [start, setStart] = useState<number | null>(value?.start ?? null);
  const [end, setEnd] = useState<number | null>(value?.end ?? null);
  const invalid = start !== null && start === end;
  function pick(nextStart: number | null, nextEnd: number | null) {
    setStart(nextStart);
    setEnd(nextEnd);
    if (nextStart !== null && nextEnd !== null && nextStart !== nextEnd)
      void usePlayHours.getState().setValue({ start: nextStart, end: nextEnd });
  }
  const options = HOURS.toSorted((a, b) => binOf(a) - binOf(b)).map((hour) => (
    <option key={hour} value={hour}>
      {label(binOf(hour))}
    </option>
  ));
  const placeholder = (
    <option value="" disabled>
      {t('placeInfo.system.playHoursPick')}
    </option>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-text">
      <label className="flex items-center gap-2">
        {t('placeInfo.system.playHoursFrom')}
        <NativeSelect
          size="sm"
          value={start ?? ''}
          onChange={(e) => pick(Number(e.target.value), end)}
        >
          {start === null && placeholder}
          {options}
        </NativeSelect>
      </label>
      <label className="flex items-center gap-2">
        {t('placeInfo.system.playHoursTo')}
        <NativeSelect
          size="sm"
          value={end ?? ''}
          onChange={(e) => pick(start, Number(e.target.value))}
        >
          {end === null && placeholder}
          {options}
        </NativeSelect>
      </label>
      {value && (
        <Button size="sm" onClick={onClear}>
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
        <p className="flex flex-wrap items-center gap-x-1.5">
          <span>{t('placeInfo.system.playHours')}</span>
          <span className={playHours ? 'text-text' : undefined}>
            {playHours ? range : t('placeInfo.system.playHoursNotSet')}
          </span>
          <Popover open={editing} onOpenChange={setEditing}>
            <PopoverTrigger asChild>
              <IconButton
                icon={<Icon.Rename size={Icon.ICON_SIZE.sm} />}
                label={t('placeInfo.system.playHoursEdit')}
                size="sm"
                variant="plain"
              />
            </PopoverTrigger>
            <PopoverContent
              align="start"
              aria-label={t('placeInfo.system.playHoursEdit')}
              className="p-3"
            >
              <PlayHoursEditor
                value={playHours}
                binOf={binOf}
                label={label}
                onClear={() => {
                  void usePlayHours.getState().setValue(null);
                  setEditing(false);
                }}
              />
            </PopoverContent>
          </Popover>
        </p>
        {share && total > 0 && (
          <p className="text-text">
            {t('placeInfo.system.playHoursShare', {
              share: share.share,
              peak: label(peakHour(counts)),
            })}
          </p>
        )}
      </div>
    </div>
  );
}
