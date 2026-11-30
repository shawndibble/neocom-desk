import { DOWNTIME_UTC_HOUR } from '@/engine/timeline';
import { sum } from '@/engine/math';
import { chunk } from '@/lib/chunk';
import { formatIskCompact } from '@/lib/isk';
import { formatTimeOfDay } from '@/lib/timestamp';
import { weekdayLabels } from '@/lib/calendarGrid';
import { utcDay } from '@/engine/localDay';
import { HOUR_MS } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import type {
  BarsChartModel,
  ChartModel,
  ChartTip,
  PunchcardChartModel,
  RingChartModel,
} from '../charts/types';
import { PUNCHCARD_HOURS } from '../charts/punchcardGeometry';
import type { WidgetSize } from '../kinds';
import { count, joinNotes, sizeLadder } from './builderKit';
import { dayTitle } from './chartTips';
import type { KillsEntry } from './kindLoaders';

const C = 'overview.widgets.chart.kills';
const WEEK_DAYS = 7;

interface KillsChartInput {
  t: Translate;
  range: number;
  days: readonly string[];
  entries: readonly KillsEntry[];
  partial?: string;
  tableRows: number;
  shipsTable?: boolean;
}

const weekdayOf = (ms: number) => (new Date(ms).getUTCDay() + 6) % WEEK_DAYS;
const weekdayName = (index: number) => weekdayLabels('monday')[index]!;
const hourText = (hour: number) => formatTimeOfDay(new Date(hour * HOUR_MS), 'UTC');

export const killWhen = (timeMs: number): string =>
  `${weekdayName(weekdayOf(timeMs))} ${formatTimeOfDay(new Date(timeMs), 'UTC')}`;

function efficiencyRing({ t, entries }: KillsChartInput): RingChartModel | undefined {
  if (entries.some((entry) => entry.value === null)) return undefined;
  const iskOf = (side: KillsEntry['side']) =>
    sum(entries.filter((entry) => entry.side === side).map((entry) => entry.value ?? 0));
  const killed = iskOf('kill');
  const lost = iskOf('loss');
  if (killed + lost <= 0) return undefined;
  const fraction = killed / (killed + lost);
  const percent = Math.round(fraction * 100);
  const isk = { killed: formatIskCompact(killed), lost: formatIskCompact(lost) };
  return {
    kind: 'ring',
    fraction,
    color: 'accent',
    centre: `${percent}%`,
    lines: [t(`${C}.ring.efficiency`), t(`${C}.ring.lost`, isk)],
    summary: t(`${C}.ring.summary`, { percent, ...isk }),
  };
}

interface Bucket {
  first: string;
  days: Set<string>;
  kills: number;
  losses: number;
}

function buckets({ range, days, entries }: KillsChartInput): { weekly: boolean; list: Bucket[] } {
  const weekly = range > WEEK_DAYS;
  const groups = weekly
    ? chunk([...days].reverse(), WEEK_DAYS)
        .map((group) => group.reverse())
        .reverse()
    : days.map((day) => [day]);
  const list = groups.map((group) => ({
    first: group[0]!,
    days: new Set(group),
    kills: 0,
    losses: 0,
  }));
  for (const entry of entries) {
    const bucket = list.find((b) => b.days.has(utcDay(entry.timeMs)));
    if (!bucket) continue;
    if (entry.side === 'kill') bucket.kills += 1;
    else bucket.losses += 1;
  }
  return { weekly, list };
}

function killsLossesBars(input: KillsChartInput): BarsChartModel {
  const { t, partial } = input;
  const { weekly, list } = buckets(input);
  const unit = weekly ? 'week' : 'day';
  const peak = Math.max(0, ...list.flatMap((b) => [b.kills, b.losses]));
  const isShort = (bucket: Bucket) => weekly && bucket.days.size < WEEK_DAYS;
  const short = list.find(isShort);
  const bucketTitle = (bucket: Bucket) => {
    const date = dayTitle(bucket.first);
    if (!weekly) return date;
    return isShort(bucket)
      ? t(`${C}.signed.daysFrom`, { count: bucket.days.size, date })
      : t(`${C}.signed.weekOf`, { date });
  };
  const tips = list.map((bucket): ChartTip => ({
    title: bucketTitle(bucket),
    rows: [
      { label: t(`overview.widgets.chart.tip.kills`), value: count(bucket.kills), tone: 'good' },
      { label: t(`overview.widgets.chart.tip.losses`), value: count(bucket.losses), tone: 'bad' },
    ],
  }));
  const shortNote = short && t(`${C}.signed.shortFirst`, { count: short.days.size });
  return {
    kind: 'bars',
    gains: true,
    values: list.flatMap((bucket) => [bucket.kills, -bucket.losses]),
    max: t(`${C}.signed.max.${unit}`, { count: peak }),
    xStart: t(`${C}.signed.xStart.${unit}`, { count: list.length }),
    xEnd: t(`${C}.signed.xEnd.${unit}`),
    tips: tips.flatMap((tip) => [tip, tip]),
    note: joinNotes(t(`${C}.signed.note.${unit}`), shortNote, partial),
    summary: joinNotes(
      t(`${C}.signed.summary.${unit}`, {
        count: list.length,
        buckets: list
          .map((bucket) => t(`${C}.signed.bucket`, { kills: bucket.kills, losses: bucket.losses }))
          .join('; '),
      }),
      shortNote,
      partial
    ),
  };
}

function punchcard(
  input: KillsChartInput,
  tableRows: number | null
): PunchcardChartModel | undefined {
  const { t, range, entries, partial } = input;
  const kills = entries.filter((entry) => entry.side === 'kill');
  if (kills.length === 0) return undefined;
  const values = Array.from({ length: WEEK_DAYS }, () => Array<number>(PUNCHCARD_HOURS).fill(0));
  for (const entry of kills) {
    values[weekdayOf(entry.timeMs)]![new Date(entry.timeMs).getUTCHours()]! += 1;
  }
  let best = { day: 0, hour: 0, value: -1 };
  values.forEach((row, day) =>
    row.forEach((value, hour) => {
      if (value > best.value) best = { day, hour, value };
    })
  );
  const dayTotals = values.map((row) => sum(row));
  const topDay = dayTotals.indexOf(Math.max(...dayTotals));
  const counted =
    tableRows !== null &&
    entries.length > tableRows &&
    t(`${C}.punchcard.counted`, { count: kills.length, rows: tableRows });
  return {
    kind: 'punchcard',
    rows: values.map((_, day) => ({ key: String(day), label: weekdayName(day) })),
    values,
    color: 'accent',
    hourLabels: [0, 6, 12, 18].map((hour) => ({ hour, label: String(hour).padStart(2, '0') })),
    downtime: { hour: DOWNTIME_UTC_HOUR, label: t('overview.widgets.chart.timeline.downtime') },
    note: joinNotes(t(`${C}.punchcard.note`, { count: range }), counted, partial),
    summary: joinNotes(
      t(`${C}.punchcard.summary`, {
        count: kills.length,
        range,
        day: weekdayName(topDay),
        dayCount: dayTotals[topDay],
        slotDay: weekdayName(best.day),
        hour: hourText(best.hour),
        slotCount: best.value,
      }),
      counted,
      partial
    ),
  };
}

export function killsCharts(
  input: KillsChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  return sizeLadder({
    S: efficiencyRing(input),
    M: killsLossesBars(input),
    L: punchcard(input, input.tableRows),
    F: punchcard(input, input.shipsTable ? null : input.tableRows),
  });
}
