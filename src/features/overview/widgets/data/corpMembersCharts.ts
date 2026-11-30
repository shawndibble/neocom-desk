import { memberStanding, type MemberActivity } from '@/engine/corp/members';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { formatTimeOfDay } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type {
  BarsChartModel,
  ChartColor,
  ChartModel,
  HBarsChartModel,
  RingChartModel,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { count, joinNotes, sizeLadder } from './builderKit';
import { hbarsFromRows } from './chartBuilders';

const C = 'overview.widgets.corpMembers.chart';
const ACTIVE_DAYS = 7;
const HOURS_DAYS = 30;
const HOURS = 24;
const hour = (h: number) => formatTimeOfDay(new Date(h * HOUR_MS), 'UTC');

type BucketId = 'day' | 'week' | 'month' | 'older' | 'unknown';

const BUCKETS: readonly { id: BucketId; underDays: number; color: ChartColor }[] = [
  { id: 'day', underDays: 1, color: 'neutral' },
  { id: 'week', underDays: ACTIVE_DAYS, color: 'neutral' },
  { id: 'month', underDays: HOURS_DAYS, color: 'neutral' },
  { id: 'older', underDays: Infinity, color: 'warning' },
];

interface MembersChartInput {
  t: Translate;
  members: readonly MemberActivity[];
  loadedAt: number;
}

interface Seen {
  logonMs: number | null;
  ageMs: number;
}

function seenOf({ members, loadedAt }: MembersChartInput): Seen[] {
  return members.flatMap((member) => {
    const { lastSeenMs } = memberStanding(member, loadedAt);
    if (lastSeenMs === null) return [];
    return [{ logonMs: member.logonMs, ageMs: Math.max(0, loadedAt - lastSeenMs) }];
  });
}

function activeRing(input: MembersChartInput, seen: readonly Seen[]): RingChartModel {
  const { t, members } = input;
  const total = members.length;
  const active = seen.filter((entry) => entry.ageMs < ACTIVE_DAYS * DAY_MS).length;
  const unknown = total - seen.length;
  const percent = Math.round((active / total) * 100);
  const facts = { active, total, days: ACTIVE_DAYS, unknown };
  return {
    kind: 'ring',
    fraction: active / total,
    color: 'accent',
    centre: `${percent}%`,
    lines: [
      t(`${C}.ring.active`, { days: ACTIVE_DAYS }),
      t(`${C}.ring.of`, facts),
      ...(unknown > 0 ? [t(`${C}.ring.unknown`, { count: unknown })] : []),
    ],
    summary: joinNotes(
      t(`${C}.ring.summary`, { ...facts, percent }),
      unknown > 0 && t(`${C}.ring.unknown`, { count: unknown })
    ),
  };
}

function lastLoginBars(input: MembersChartInput, seen: readonly Seen[]): HBarsChartModel | null {
  const { t, members } = input;
  const counts = new Map<BucketId, number>(BUCKETS.map((bucket) => [bucket.id, 0]));
  for (const entry of seen) {
    const bucket = BUCKETS.find((b) => entry.ageMs < b.underDays * DAY_MS)!;
    counts.set(bucket.id, (counts.get(bucket.id) ?? 0) + 1);
  }
  const unknown = members.length - seen.length;
  const rows = [
    ...BUCKETS.map((bucket) => ({ id: bucket.id, color: bucket.color })),
    ...(unknown > 0 ? [{ id: 'unknown' as const, color: 'neutral' as const }] : []),
  ].map(({ id, color }) => {
    const value = id === 'unknown' ? unknown : (counts.get(id) ?? 0);
    return { key: id, label: t(`${C}.bucket.${id}`), value, text: count(value), color };
  });
  return hbarsFromRows(t, rows, t(`${C}.bucket.note`));
}

function loginHours(input: MembersChartInput, seen: readonly Seen[]): BarsChartModel | undefined {
  const { t, loadedAt } = input;
  const recent = seen.flatMap(({ logonMs }) =>
    logonMs !== null && loadedAt - logonMs < HOURS_DAYS * DAY_MS ? [logonMs] : []
  );
  if (recent.length === 0) return undefined;
  const values = Array<number>(HOURS).fill(0);
  for (const logonMs of recent) values[new Date(logonMs).getUTCHours()]! += 1;
  const peak = Math.max(...values);
  const peakHour = values.indexOf(peak);
  return {
    kind: 'bars',
    values,
    max: t(`${C}.hours.max`, { count: peak }),
    xStart: hour(0),
    xEnd: hour(HOURS - 1),
    tips: values.map((value, h) => ({
      title: t(`${C}.hours.tip`, { hour: hour(h) }),
      rows: [{ label: t(`${C}.hours.members`), value: count(value) }],
    })),
    note: t(`${C}.hours.note`, { days: HOURS_DAYS }),
    summary: t(`${C}.hours.summary`, {
      count: recent.length,
      days: HOURS_DAYS,
      hour: hour(peakHour),
      peak,
      items: values.flatMap((value, h) => (value > 0 ? [`${hour(h)} ${value}`] : [])).join(', '),
    }),
  };
}

export function corpMembersCharts(
  input: MembersChartInput
): Partial<Record<WidgetSize, ChartModel>> | undefined {
  const seen = seenOf(input);
  if (input.members.length === 0 || seen.length === 0) return undefined;
  const buckets = lastLoginBars(input, seen);
  const hours = loginHours(input, seen) ?? buckets;
  return sizeLadder({ S: activeRing(input, seen), M: buckets, L: hours, F: hours });
}
