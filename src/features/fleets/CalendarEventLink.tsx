import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GrantNote } from '@/app/GrantNote';
import { Field, Fields, NativeSelect, Spinner } from '@/components/ui';
import { plainTextActionClassName } from '@/components/ui/plainTextActionClassName';
import type { CalendarEventSummary } from '@/esi/endpoints';
import { loadCalendarEvents } from '@/features/character/calendar';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useTimeZone } from '@/lib/timeFormat';
import { formatOpStart } from './opText';

const NONE: readonly CalendarEventSummary[] = [];

export function CalendarEventLink({
  characterId,
  value,
  onPick,
}: {
  characterId: number | null;
  value: number | null;
  onPick: (event: CalendarEventSummary | null) => void;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  const [shown, setShown] = useState(value !== null);
  const load = useCallback(
    async () => (await loadCalendarEvents(characterId!)).cached?.data ?? [],
    [characterId]
  );
  const read = useKeyedLoad(shown && characterId !== null ? String(characterId) : null, load);
  if (!shown)
    return (
      <button
        type="button"
        className={plainTextActionClassName('py-1 text-xs')}
        onClick={() => setShown(true)}
      >
        {t('fleets.dialog.linkEvent')}
      </button>
    );
  const events = read.data ?? NONE;
  return (
    <div className="space-y-2">
      <Fields variant="stacked">
        <Field
          label={t('fleets.dialog.event')}
          htmlFor="op-event"
          note={t('fleets.dialog.eventNote')}
        >
          <NativeSelect
            id="op-event"
            value={value ?? ''}
            onChange={(event) =>
              onPick(events.find((e) => e.event_id === Number(event.target.value)) ?? null)
            }
          >
            <option value="">{t('fleets.dialog.notLinked')}</option>
            {value !== null && !events.some((e) => e.event_id === value) && (
              <option value={value}>{t('fleets.dialog.linkedEvent')}</option>
            )}
            {events.map((e) => (
              <option key={e.event_id} value={e.event_id}>
                {e.title}, {formatOpStart(Date.parse(e.event_date), timeZone, t)}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </Fields>
      {read.status === 'loading' && <Spinner size="sm" label={t('common.loading')} showLabel />}
      {characterId !== null && (
        <GrantNote characterId={characterId} endpoints={['getCharacterCalendar']} />
      )}
    </div>
  );
}
