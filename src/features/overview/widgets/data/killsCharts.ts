import { sum } from '@/engine/math';
import { chunk } from '@/lib/chunk';
import { formatIskCompact } from '@/lib/isk';
import { formatTimeOfDay } from '@/lib/timestamp';
import { utcDay } from '@/engine/localDay';
import type { Translate } from '@/lib/translate';
import type {
  BarsChartModel,
  ChartModel,
  ChartTip,
  PunchcardChartModel,
  RingChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { count, joinNotes, sizeLadder } from './builderKit';
import { dayTitle } from './chartTips';
import { weekdayOf } from '../charts/punchcardGeometry';
import { hourText, weekdayName, weekHourGrid, weekHourPunchcard } from './punchcardFrame';
import type { KillmailEntry } from './killmailFeed';

const C = 'widgetCharts.common.kills';
const WEEK_DAYS = 7;

export interface KillsChartInput {
  t: Translate;
  range: number;
  days: readonly string[];
  entries: readonly KillmailEntry[];
  partial?: string;
  listedRows: { L: number | null; F: number | null };
}

export const killWhen = (timeMs: number): string =>
  `${weekdayName(weekdayOf(timeMs))} ${formatTimeOfDay(new Date(timeMs), 'UTC')}`;

function efficiencyRing({ t, entries }: KillsChartInput): RingChartModel | undefined {
  if (entries.some((entry) => entry.value === null)) return undefined;
  const iskOf = (side: KillmailEntry['side']) =>
    sum(entries.filter((entry) => entry.side === side).map((entry) => entry.value ?? 0));
  return iskEfficiencyRing(t, iskOf('kill'), iskOf('loss'));
}

export function iskEfficiencyRing(
  t: Translate,
  killed: number,
  lost: number,
  note?: string
): RingChartModel | undefined {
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
    ...(note ? { note } : {}),
    summary: joinNotes(t(`${C}.ring.summary`, { percent, ...isk }), note),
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
      { label: t('widgetCharts.common.tip.kills'), value: count(bucket.kills), tone: 'good' },
      { label: t('widgetCharts.common.tip.losses'), value: count(bucket.losses), tone: 'bad' },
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
  listedRows: number | null
): PunchcardChartModel | undefined {
  const { t, range, entries, partial } = input;
  const kills = entries.filter((entry) => entry.side === 'kill');
  if (kills.length === 0) return undefined;
  const grid = weekHourGrid(kills.map((entry) => entry.timeMs));
  const counted =
    listedRows !== null &&
    entries.length > listedRows &&
    t(`${C}.punchcard.counted`, { count: kills.length, rows: listedRows });
  return weekHourPunchcard(t, grid, {
    color: 'accent',
    note: joinNotes(t(`${C}.punchcard.note`, { count: range }), counted, partial),
    summary: joinNotes(
      t(`${C}.punchcard.summary`, {
        count: kills.length,
        range,
        day: weekdayName(grid.topDay.day),
        dayCount: grid.topDay.count,
        slotDay: weekdayName(grid.topSlot.day),
        hour: hourText(grid.topSlot.hour),
        slotCount: grid.topSlot.count,
      }),
      counted,
      partial
    ),
  });
}

export function killsCharts(
  input: KillsChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  return sizeLadder({
    S: efficiencyRing(input),
    M: killsLossesBars(input),
    L: punchcard(input, input.listedRows.L),
    F: punchcard(input, input.listedRows.F),
  });
}
