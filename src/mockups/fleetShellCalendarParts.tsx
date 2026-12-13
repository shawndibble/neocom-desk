import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
  IconButton,
  PageHeader,
  Panel,
  eyebrowClassName,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { KIND_TEXT, kindSegmentClassName } from '@/components/ui/kindTone';
import type { CharacterBoardItem, CharacterBoardItemKind } from '@/engine/character/board';
import { countsByDay } from '@/engine/character/deadlines';
import { cellDayStart, dayStart } from '@/engine/localDay';
import { CalendarClocks } from '@/features/character/CalendarClocks';
import { KindGlyph } from '@/features/character/CalendarKindFilterMenu';
import { CharacterBoardRow } from '@/features/character/CharacterBoardRow';
import { KIND_ICON } from '@/features/character/calendarKindIcons';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { RESPONSE_KEY, RESPONSE_TEXT_TONE } from '@/features/character/calendarResponseTone';
import { buildDaysFrom, buildMonthGrid, weekdayLabels } from '@/lib/calendarGrid';
import { cx } from '@/lib/cx';
import { formatDuration } from '@/lib/duration';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimeOfDay } from '@/lib/timestamp';
import { OPS, type MockOp } from './fleetOpsFixtures';
import { FleetGlyph } from './fleetOpsShell';
import { NewComponent } from './NewComponent';

const NOW = Date.UTC(2026, 11, 12, 19, 40);
const TODAY = new Date(2026, 11, 12);

const OP_TIMES: Record<string, number> = {
  'op-1': Date.UTC(2026, 11, 12, 19, 0),
  'op-2': Date.UTC(2026, 11, 13, 17, 0),
  'op-3': Date.UTC(2026, 11, 14, 20, 30),
  'op-4': Date.UTC(2026, 11, 18, 18, 0),
  'op-5': Date.UTC(2026, 11, 5, 21, 0),
};

const OP_RESPONSE: Partial<Record<string, 'accepted' | 'not_responded'>> = {
  'op-1': 'accepted',
  'op-3': 'not_responded',
};

function boardItem(
  id: string,
  kind: CharacterBoardItemKind,
  subject: string,
  deadlineMs: number
): CharacterBoardItem {
  return {
    id,
    sourceId: id,
    kind,
    subject,
    detail: '',
    deadlineMs,
    remainingMs: deadlineMs - NOW,
    response: kind === 'calendarEvent' ? 'tentative' : null,
    important: false,
  };
}

const OTHER_ITEMS: readonly CharacterBoardItem[] = [
  boardItem('job', 'industryJob', 'Ferox Blueprint: manufacturing', Date.UTC(2026, 11, 12, 22, 0)),
  boardItem('skill', 'skillTraining', 'Logistics Cruisers V', Date.UTC(2026, 11, 13, 9, 0)),
  boardItem('event', 'calendarEvent', 'Corp town hall', Date.UTC(2026, 11, 16, 19, 0)),
];

interface DayEntry {
  readonly count: number;
  readonly kinds: readonly CharacterBoardItemKind[];
  readonly fleet: boolean;
}

function useDayEntries(): Map<number, DayEntry> {
  const zone = useTimeZone();
  const days = new Map<number, DayEntry>();
  for (const [key, load] of countsByDay(OTHER_ITEMS, zone)) {
    days.set(key, { ...load, fleet: false });
  }
  for (const op of OPS) {
    const key = dayStart(OP_TIMES[op.id]!, zone);
    const day = days.get(key);
    days.set(key, { count: (day?.count ?? 0) + 1, kinds: day?.kinds ?? [], fleet: true });
  }
  return days;
}

function dayAriaLabel(date: Date, entry: DayEntry | undefined): string {
  const day = date.toDateString();
  if (!entry) return `${day}: nothing due`;
  return `${day}: ${entry.count} due${entry.fleet ? ', including a fleet op' : ''}`;
}

function FleetMap() {
  const zone = useTimeZone();
  const entries = useDayEntries();
  const [selected, setSelected] = useState<number | null>(null);
  const todayMs = dayStart(NOW, zone);
  return (
    <div className="grid grid-cols-7 divide-x divide-line border-b border-line">
      {weekdayLabels('monday').map((label) => (
        <div
          key={label}
          className={cx(eyebrowClassName, 'border-b border-line px-2 py-1 text-center')}
        >
          {label}
        </div>
      ))}
      {buildMonthGrid(TODAY, TODAY, 'monday').map((day) => {
        const ms = cellDayStart(day.date, zone);
        const entry = entries.get(ms);
        return (
          <button
            key={day.key}
            type="button"
            aria-pressed={selected === ms}
            aria-label={dayAriaLabel(day.date, entry)}
            onClick={() => setSelected(selected === ms ? null : ms)}
            className={cx(
              'flex min-h-20 flex-col border-b border-line p-1.5 text-left',
              focusRingInsetClassName,
              selected === ms
                ? 'bg-accent/15 ring-1 ring-accent-dim ring-inset'
                : 'hover:bg-panel-2',
              day.isToday && 'ring-1 ring-accent ring-inset',
              !day.inCurrentMonth && 'bg-panel/40',
              ms < todayMs && !entry && 'calendar-map-past'
            )}
          >
            <span className="flex items-baseline justify-between gap-1 text-[0.6875rem] text-text-dim tabular-nums">
              <span className={day.isToday ? 'font-semibold text-accent' : undefined}>
                {day.date.getDate()}
              </span>
              {entry && <span>{entry.count}</span>}
            </span>
            {entry && (
              <span className="mt-auto flex flex-wrap items-center gap-0.5 pt-1">
                {entry.fleet && (
                  <FleetGlyph
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-accent md:size-4"
                  />
                )}
                {entry.kinds.map((kind) => {
                  const Glyph = KIND_ICON[kind];
                  return (
                    <Glyph
                      key={kind}
                      aria-hidden="true"
                      className={cx('size-3.5 shrink-0 md:size-4', KIND_TEXT[kind])}
                    />
                  );
                })}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function FleetTicker() {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const entries = useDayEntries();
  const [selected, setSelected] = useState<number | null>(null);
  const weekday = new Intl.DateTimeFormat('en', { weekday: 'short' });
  return (
    <div className="edge-fade-x flex gap-1 overflow-x-auto overscroll-x-contain">
      {buildDaysFrom(TODAY, 14, TODAY).map((day) => {
        const ms = cellDayStart(day.date, zone);
        const entry = entries.get(ms);
        return (
          <button
            key={day.key}
            type="button"
            aria-pressed={selected === ms}
            aria-label={dayAriaLabel(day.date, entry)}
            onClick={() => setSelected(selected === ms ? null : ms)}
            className={cx(
              'flex min-h-9 w-12 shrink-0 flex-col items-center gap-1 rounded-xs border px-1 py-1.5',
              focusRingInsetClassName,
              selected === ms ? 'border-accent-dim bg-accent/15' : 'border-transparent'
            )}
          >
            <span
              className={cx(
                'text-[0.6875rem] font-semibold tracking-widest uppercase',
                day.isToday ? 'text-accent' : 'text-text-dim'
              )}
            >
              {day.isToday ? t('calendar.map.today') : weekday.format(day.date)}
            </span>
            <span className="text-base leading-none font-semibold tabular-nums">
              {day.date.getDate()}
            </span>
            <span aria-hidden="true" className="flex h-0.5 w-6 gap-px overflow-hidden rounded-full">
              {entry?.fleet && <span className="flex-1 bg-accent" />}
              {entry?.kinds.map((kind) => (
                <span key={kind} className={kindSegmentClassName(kind)} />
              ))}
            </span>
            <span className="h-3.5 text-[0.6875rem] leading-3.5 text-text-dim tabular-nums">
              {entry?.count ?? ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function FleetOpRow({ op }: { op: MockOp }) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const atMs = OP_TIMES[op.id]!;
  const response = OP_RESPONSE[op.id];
  return (
    <Link
      to={`/fleets/${op.id}`}
      className={cx(
        'group flex min-h-9 w-full items-start gap-2.5 px-3 py-2 text-left',
        rowInteractiveClassName,
        focusRingInsetClassName
      )}
    >
      <FleetGlyph aria-hidden="true" className="size-4 shrink-0 text-accent" />
      {op.linkedEvent && <KindGlyph kind="calendarEvent" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-sm font-bold text-accent tabular-nums">
            {op.state === 'live'
              ? 'Live now'
              : t('calendar.due', { duration: formatDuration((atMs - NOW) / 1000) })}
          </span>
          {response && (
            <span
              className={cx(
                'ml-auto shrink-0 text-[0.6875rem] font-semibold tracking-widest uppercase',
                RESPONSE_TEXT_TONE[response]
              )}
            >
              {t(RESPONSE_KEY[response])}
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-sm font-semibold">{op.title}</span>
        <span className="mt-0.5 block truncate text-xs text-text-dim">
          {formatTimeOfDay(new Date(atMs), zone)} · Fleet op · {op.formUp} · {op.audienceName}
          {op.linkedEvent && ' · In-game event'}
        </span>
      </span>
      <Icon.Descend
        size={Icon.ICON_SIZE.sm}
        aria-hidden="true"
        className="mt-1 shrink-0 text-text-faint group-hover:text-accent group-focus-visible:text-accent"
      />
    </Link>
  );
}

function FleetRail() {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const todayMs = dayStart(NOW, zone);
  const entries = [
    ...OTHER_ITEMS.map((item) => ({
      atMs: item.deadlineMs,
      key: item.id,
      row: <CharacterBoardRow item={item} />,
    })),
    ...OPS.map((op) => ({
      atMs: OP_TIMES[op.id]!,
      key: op.id,
      row: (
        <NewComponent name="FleetOpRailRow">
          <FleetOpRow op={op} />
        </NewComponent>
      ),
    })),
  ]
    .filter((entry) => dayStart(entry.atMs, zone) >= todayMs)
    .sort((a, b) => a.atMs - b.atMs);
  const dayKeys = [...new Set(entries.map((entry) => dayStart(entry.atMs, zone)))];
  const formatter = new Intl.DateTimeFormat('en', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: zone,
  });
  return (
    <Panel padded={false} className="min-w-0 lg:w-[30rem] lg:min-w-72 lg:max-w-[45%] lg:shrink-0">
      <div className="border-b border-line px-3 py-2">
        <CalendarClocks />
      </div>
      <ul aria-label={t('calendar.rail.title')}>
        {dayKeys.map((key) => {
          const rows = entries.filter((entry) => dayStart(entry.atMs, zone) === key);
          const date = formatter.format(key);
          return (
            <li key={key}>
              <h3 className={cx(eyebrowClassName, 'border-y border-line bg-panel-2 px-3 py-1.5')}>
                {key === todayMs ? t('calendar.day.today', { date }) : date}
                <span className="float-right tabular-nums">{rows.length}</span>
              </h3>
              <ul className="divide-y divide-line">
                {rows.map((entry) => (
                  <li key={entry.key}>{entry.row}</li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const FILTER_KINDS: readonly CharacterBoardItemKind[] = [
  'calendarEvent',
  'skillTraining',
  'industryJob',
];

function FleetFilterMenu({ defaultOpen }: { defaultOpen: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const [showFleet, setShowFleet] = useState(true);
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <IconButton icon={<Icon.Filter />} label={t('calendar.filter.open')} pressed={!showFleet} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <p className={cx(eyebrowClassName, 'px-2 py-1.5')}>{t('calendar.filter.title')}</p>
        {FILTER_KINDS.map((kind) => (
          <DropdownMenuCheckboxItem key={kind} checked onSelect={(event) => event.preventDefault()}>
            <KindGlyph kind={kind} />
            <span className="flex-1">{t(KIND_LABEL[kind])}</span>
            <span className="ml-2 text-[0.6875rem] text-text-dim tabular-nums">1</span>
          </DropdownMenuCheckboxItem>
        ))}
        <NewComponent name="FleetOpKind">
          <DropdownMenuCheckboxItem
            checked={showFleet}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() => setShowFleet((value) => !value)}
          >
            <FleetGlyph aria-hidden="true" className="size-4 shrink-0 text-accent" />
            <span className="flex-1">Fleet op</span>
            <span className="ml-2 text-[0.6875rem] text-text-dim tabular-nums">{OPS.length}</span>
          </DropdownMenuCheckboxItem>
        </NewComponent>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FleetCalendar({
  phone = false,
  filterOpen = false,
}: {
  phone?: boolean;
  filterOpen?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-page space-y-3 p-4">
      <PageHeader
        title={t('calendar.title')}
        actions={<FleetFilterMenu defaultOpen={filterOpen} />}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        {phone ? (
          <NewComponent name="FleetOpKind">
            <Panel padded className="w-full">
              <FleetTicker />
            </Panel>
          </NewComponent>
        ) : (
          <div className="w-full min-w-0 lg:flex-1">
            <NewComponent name="FleetOpKind">
              <Panel padded={false} title="December 2026">
                <FleetMap />
              </Panel>
            </NewComponent>
          </div>
        )}
        <FleetRail />
      </div>
    </div>
  );
}
