import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput } from '@/components/ui';
import { plainTextActionClassName } from '@/components/ui/plainTextActionClassName';
import { useTimeFormat, type TimeFormat } from '@/lib/timeFormat';
import { fromDateTimeInput, toDateTimeInput } from './opText';

const ZONE_LABEL: Record<TimeFormat, string> = {
  local: 'fleets.dialog.yourTime',
  eve: 'fleets.dialog.eveTime',
};

export function StartTimeField({
  value,
  onChange,
}: {
  value: number;
  onChange: (ms: number) => void;
}) {
  const { t } = useTranslation();
  const preferred = useTimeFormat((state) => state.value);
  const [picked, setPicked] = useState<TimeFormat | null>(null);
  const zone = picked ?? preferred;
  const other: TimeFormat = zone === 'eve' ? 'local' : 'eve';
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-text-dim">
        <label htmlFor="op-start">{t('fleets.dialog.starts', { zone: t(ZONE_LABEL[zone]) })}</label>
        <button
          type="button"
          className={plainTextActionClassName('py-1')}
          onClick={() => setPicked(other)}
        >
          {t('fleets.dialog.useZone', { zone: t(ZONE_LABEL[other]) })}
        </button>
      </div>
      <TextInput
        id="op-start"
        type="datetime-local"
        className="w-full"
        value={toDateTimeInput(value, zone)}
        onChange={(event) => {
          const next = fromDateTimeInput(event.target.value, zone);
          if (next !== null) onChange(next);
        }}
      />
      <p className="text-xs text-text-dim">
        {t('fleets.dialog.otherZone', {
          time: toDateTimeInput(value, other).replace('T', ' '),
          zone: t(ZONE_LABEL[other]),
        })}
      </p>
    </div>
  );
}
