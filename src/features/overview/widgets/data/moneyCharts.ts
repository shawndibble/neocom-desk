import type { WalletJournalEntry } from '@/esi/endpoints';
import type { JournalBreakdown } from '@/features/character/walletJournalFilter';
import { journalRefKey } from '@/engine/journalNetting';
import { shiftUtcDate, utcDay, utcDayOf } from '@/engine/localDay';
import { formatIskCompact, formatIskCompactSigned } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import type {
  CalendarHeatmapChartModel,
  ChartModel,
  DonutChartModel,
  StackPart,
  TreemapChartModel,
  TreemapTile,
  WaterfallChartModel,
  WaterfallStep,
} from '../charts/types';
import { waterfallBaseline } from '../charts/waterfallGeometry';
import type { WidgetSize } from '../kinds';
import { TREEMAP_TILES } from '../charts/sizing';
import type { NetWorthCharacter, NetWorthLocation } from './kindLoaders';
import { shareCell } from './cellKit';
import { calendarFrame } from './calendarFrame';
import { journalCoverageDays, withinRange } from './chartSeries';
import { dayTitle } from './chartTips';
import { foldTail, joinNotes, sizeLadder } from './builderKit';
import { flowBars, flowRowsTable } from './moneyModels';
import { signedCell } from './cellKit';
import type { TableModel, TableRowModel } from './types';

const G = 'overview.widgets.wallet.chart';
const C = 'overview.widgets.chart';

export const WATERFALL_STEPS = { L: 4, F: 7 } as const;
export const CALENDAR_MIN_DAYS = 28;
const BALANCE_TOLERANCE = 1;

type RefGroup =
  | 'bounties'
  | 'missions'
  | 'market'
  | 'fees'
  | 'contracts'
  | 'industry'
  | 'planetary'
  | 'skills'
  | 'transfers'
  | 'insurance'
  | 'other';

const BY_REF: Readonly<Record<string, RefGroup>> = {
  bounty_prize: 'bounties',
  bounty_prizes: 'bounties',
  ess_escrow_transfer: 'bounties',
  corporate_reward_payout: 'missions',
  market_transaction: 'market',
  market_escrow: 'market',
  plex_bought: 'market',
  plex_sold: 'market',
  brokers_fee: 'fees',
  transaction_tax: 'fees',
  market_provider_tax: 'fees',
  contract_brokers_fee: 'fees',
  contract_sales_tax: 'fees',
  industry_job_tax: 'industry',
  reprocessing_tax: 'industry',
  manufacturing: 'industry',
  copying: 'industry',
  reaction: 'industry',
  reverse_engineering: 'industry',
  skill_purchase: 'skills',
  player_donation: 'transfers',
  player_trading: 'transfers',
  corporation_account_withdrawal: 'transfers',
  insurance: 'insurance',
};

const BY_PREFIX: readonly (readonly [string, RefGroup])[] = [
  ['bounty_', 'bounties'],
  ['agent_', 'missions'],
  ['contract_', 'contracts'],
  ['researching_', 'industry'],
  ['planetary_', 'planetary'],
];

export function refGroup(refKey: string): RefGroup {
  return BY_REF[refKey] ?? BY_PREFIX.find(([prefix]) => refKey.startsWith(prefix))?.[1] ?? 'other';
}

export interface FlowWindow {
  t: Translate;
  now: number;
  range: number;
  all: readonly WalletJournalEntry[];
  entries: WalletJournalEntry[];
  note: string;
}

export function flowWindow(
  t: Translate,
  all: readonly WalletJournalEntry[],
  now: number,
  range: number
): FlowWindow {
  const covered = journalCoverageDays(all, now);
  return {
    t,
    now,
    range,
    all,
    entries: withinRange(all, now, range),
    note:
      covered > 0 && covered < range
        ? t(`${C}.walletFlow.noteCovered`, { count: range, covered })
        : t(`${C}.walletFlow.note`, { count: range }),
  };
}

interface GroupFlow {
  group: RefGroup;
  income: number;
  expense: number;
  net: number;
}

function groupFlows(entries: readonly WalletJournalEntry[]): GroupFlow[] {
  const flows = new Map<RefGroup, GroupFlow>();
  for (const entry of entries) {
    const amount = entry.amount ?? 0;
    if (amount === 0) continue;
    const group = refGroup(journalRefKey(entry));
    const flow = flows.get(group) ?? { group, income: 0, expense: 0, net: 0 };
    if (amount > 0) flow.income += amount;
    else flow.expense -= amount;
    flow.net += amount;
    flows.set(group, flow);
  }
  return [...flows.values()];
}

export interface BalanceBridge {
  start: number;
  end: number;
  unlisted: number;
}

export function balanceBridge(
  entries: readonly WalletJournalEntry[],
  balance: number
): BalanceBridge | null {
  const sorted = [...entries].sort(
    (a, b) => Date.parse(a.date) - Date.parse(b.date) || a.id - b.id
  );
  const first = sorted[0];
  const last = sorted.at(-1);
  if (typeof first?.balance !== 'number' || typeof first.amount !== 'number') return null;
  if (typeof last?.balance !== 'number') return null;
  const start = first.balance - first.amount;
  const net = sorted.reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
  if (Math.abs(start + net - last.balance) > BALANCE_TOLERANCE) return null;
  const unlisted = balance - last.balance;
  return {
    start,
    end: balance,
    unlisted: Math.abs(unlisted) > BALANCE_TOLERANCE ? unlisted : 0,
  };
}

type GroupNet = readonly [RefGroup, number];

const bySize = (a: GroupNet, b: GroupNet) => Math.abs(b[1]) - Math.abs(a[1]);

function waterfallSteps(t: Translate, flows: readonly GroupFlow[], maxSteps: number) {
  const moved = flows
    .filter((flow) => flow.net !== 0)
    .map((flow): GroupNet => [flow.group, flow.net]);
  const ranked = [
    ...moved.filter(([group]) => group !== 'other').sort(bySize),
    ...moved.filter(([group]) => group === 'other'),
  ];
  const folded = foldTail(ranked, maxSteps, (rest): GroupNet => [
    'other',
    rest.reduce((sum, [, net]) => sum + net, 0),
  ]);
  const step = ([key, delta]: GroupNet): WaterfallStep => ({
    key,
    label: t(`${G}.group.${key}`),
    delta,
    text: formatIskCompactSigned(delta),
  });
  const other = folded.find(([group]) => group === 'other');
  return [
    ...folded
      .filter(([group]) => group !== 'other')
      .sort((a, b) => Number(b[1] > 0) - Number(a[1] > 0) || bySize(a, b))
      .map(step),
    ...(other && other[1] !== 0 ? [step(other)] : []),
  ];
}

const balanceRow = (key: string, label: string, value: number): TableRowModel => ({
  key,
  cells: [label, { text: formatIskCompact(value), iskAmount: value }, '', '', ''],
});

export function groupTable(window: FlowWindow, bridge: BalanceBridge | null = null): TableModel {
  const { t, entries } = window;
  const table = flowRowsTable(
    t,
    { key: 'group', label: t(`${G}.col.group`) },
    groupFlows(entries)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
      .map((flow) => ({ ...flow, key: flow.group, label: t(`${G}.group.${flow.group}`) }))
  );
  if (!bridge || table.rows.length === 0) return table;
  const unlisted: TableRowModel[] =
    bridge.unlisted === 0
      ? []
      : [
          {
            key: 'unlisted',
            cells: [
              { text: t(`${G}.group.unlisted`), hint: t(`${G}.unlistedHint`) },
              signedCell(formatIskCompactSigned(bridge.unlisted), bridge.unlisted),
              '',
              '',
              '',
            ],
          },
        ];
  return {
    ...table,
    rows: [
      balanceRow('start', t(`${G}.startRow`), bridge.start),
      ...table.rows,
      ...unlisted,
      balanceRow('now', t(`${G}.nowRow`), bridge.end),
    ],
  };
}

const stepList = (steps: readonly WaterfallStep[]) =>
  steps.map((s) => `${s.label} ${s.text}`).join(', ');

function bridged(
  t: Translate,
  steps: readonly WaterfallStep[],
  bridge: BalanceBridge
): Pick<WaterfallChartModel, 'start' | 'end' | 'baseline' | 'summary'> {
  const start = {
    label: t(`${G}.start`),
    value: bridge.start,
    text: formatIskCompact(bridge.start),
  };
  const end = { label: t(`${G}.now`), value: bridge.end, text: formatIskCompact(bridge.end) };
  const base = waterfallBaseline({ start, steps: [...steps], end });
  return {
    start,
    end,
    ...(base === null
      ? {}
      : {
          baseline: {
            value: base,
            text: t(`${G}.waterfall.from`, { isk: formatIskCompact(base) }),
          },
        }),
    summary: t(`${G}.waterfall.bridgeSummary`, {
      start: start.text,
      end: end.text,
      steps: stepList(steps),
    }),
  };
}

export function walletWaterfall(
  window: FlowWindow,
  maxSteps: number,
  bridge: BalanceBridge | null = null
): WaterfallChartModel | null {
  const { t, entries, note } = window;
  const flows = groupFlows(entries);
  const unlisted = bridge && bridge.unlisted !== 0 ? bridge.unlisted : 0;
  const grouped = waterfallSteps(t, flows, maxSteps - (unlisted === 0 ? 0 : 1));
  if (grouped.length === 0) return null;
  const steps: WaterfallStep[] =
    unlisted === 0
      ? grouped
      : [
          ...grouped,
          {
            key: 'unlisted',
            label: t(`${G}.group.unlisted`),
            delta: unlisted,
            text: formatIskCompactSigned(unlisted),
          },
        ];
  if (bridge) return { kind: 'waterfall', steps, note, ...bridged(t, steps, bridge) };
  const net = flows.reduce((sum, flow) => sum + flow.net, 0);
  return {
    kind: 'waterfall',
    steps,
    end: { label: t(`${G}.net`), value: net, text: formatIskCompactSigned(net) },
    note,
    summary: t(`${G}.waterfall.summary`, {
      net: formatIskCompactSigned(net),
      steps: stepList(steps),
    }),
  };
}

export function walletCalendar(window: FlowWindow): CalendarHeatmapChartModel | null {
  const { t, all, now, range } = window;
  const span = Math.min(range, journalCoverageDays(all, now));
  if (span < CALENDAR_MIN_DAYS) return null;
  const byDay = new Map<string, number>();
  for (const entry of all) {
    const day = utcDayOf(entry.date);
    byDay.set(day, (byDay.get(day) ?? 0) + (entry.amount ?? 0));
  }
  const today = utcDay(now);
  const values = Array.from({ length: span }, (_, i) => {
    const day = shiftUtcDate(today, i - (span - 1));
    return { day, value: byDay.get(day) ?? 0 };
  });
  const best = values.reduce((top, v) => (v.value > top.value ? v : top), values[0]!);
  const worst = values.reduce((low, v) => (v.value < low.value ? v : low), values[0]!);
  return {
    kind: 'calendar',
    ...calendarFrame(values),
    scale: { kind: 'diverging', gain: t(`${C}.calendar.gain`), loss: t(`${C}.calendar.loss`) },
    legend: { less: t(`${C}.calendar.less`), more: t(`${C}.calendar.more`) },
    note: t(`${G}.calendar.note`, { count: span }),
    summary: t(`${G}.calendar.summary`, {
      count: span,
      up: values.filter((v) => v.value > 0).length,
      down: values.filter((v) => v.value < 0).length,
      best: formatIskCompactSigned(best.value),
      bestDay: dayTitle(best.day),
      worst: formatIskCompactSigned(worst.value),
      worstDay: dayTitle(worst.day),
    }),
  };
}

export function flowLadder(
  window: FlowWindow,
  bridge: BalanceBridge | null = null
): Partial<Record<WidgetSize, ChartModel>> {
  const large = walletWaterfall(window, WATERFALL_STEPS.L, bridge);
  const full = walletCalendar(window) ?? walletWaterfall(window, WATERFALL_STEPS.F, bridge);
  return sizeLadder({ L: large, F: full }) ?? {};
}

export function flowSummary(t: Translate, flow: JournalBreakdown, range: number): string {
  return t(`${C}.walletFlow.summary`, {
    income: formatIskCompact(flow.totalIn),
    spending: formatIskCompact(flow.totalOut),
    net: formatIskCompactSigned(flow.net),
    count: range,
  });
}

export function netBars(window: FlowWindow, summary: string) {
  const { t, entries, now, range, note } = window;
  return flowBars(t, entries, now, range, note, summary);
}

function wholePercents(values: readonly number[]): number[] {
  const sum = values.reduce((acc, value) => acc + Math.max(0, value), 0);
  if (sum <= 0) return values.map(() => 0);
  const exact = values.map((value) => (Math.max(0, value) / sum) * 100);
  const floors = exact.map(Math.floor);
  const short = 100 - floors.reduce((acc, value) => acc + value, 0);
  const byRemainder = exact
    .map((value, i) => ({ i, rest: value - floors[i]! }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of byRemainder.slice(0, short)) floors[i] = floors[i]! + 1;
  return floors;
}

export function layerDonut(
  t: Translate,
  parts: readonly StackPart[],
  total: number,
  summary: string
): DonutChartModel | null {
  const percents = wholePercents(parts.map((part) => part.value));
  if (percents.every((value) => value === 0)) return null;
  const underOne = parts.filter((part, i) => part.value > 0 && percents[i] === 0);
  return {
    kind: 'donut',
    parts: parts.flatMap((part, i) =>
      percents[i]! > 0
        ? [{ key: part.key, label: part.label, value: percents[i]!, color: part.color }]
        : []
    ),
    centre: formatIskCompact(total),
    centreNote: t('overview.isk'),
    note: joinNotes(
      t('overview.widgets.netWorth.chart.donutNote'),
      underOne.length > 0 &&
        t('overview.widgets.netWorth.chart.underOne', {
          layers: underOne.map((part) => part.label).join(', '),
        })
    ),
    summary,
  };
}

const N = 'overview.widgets.netWorth';
const ELSEWHERE = 'elsewhere';

interface StationValue {
  key: string;
  label: string;
  value: number;
}

function stationLabel(t: Translate, place: NetWorthLocation): string {
  if (place.name) return place.name;
  return place.kind === 'station'
    ? t('assets.stationLabel', { id: place.id })
    : t('assets.structureLabel', { id: place.id });
}

function stationValues(
  t: Translate,
  characters: readonly NetWorthCharacter[]
): StationValue[] | null {
  const byKey = new Map<string, StationValue>();
  for (const character of characters) {
    if (!character.locations) {
      if (character.layers.assets > 0) return null;
      continue;
    }
    for (const place of character.locations) {
      const docked = place.kind === 'station' || place.kind === 'structure';
      const key = docked ? `${place.kind}:${place.id}` : ELSEWHERE;
      const held = byKey.get(key);
      if (held) {
        held.value += place.value;
        if (docked && place.name && held.label !== place.name) held.label = place.name;
        continue;
      }
      byKey.set(key, {
        key,
        label: docked ? stationLabel(t, place) : t(`${N}.chart.elsewhere`),
        value: place.value,
      });
    }
  }
  const ranked = [...byKey.values()]
    .filter((row) => row.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  return ranked.length > 0 ? ranked : null;
}

export interface AssetsByStation {
  treemap: TreemapChartModel;
  table: TableModel;
}

export function assetsByStation(
  t: Translate,
  characters: readonly NetWorthCharacter[],
  asOf: string
): AssetsByStation | null {
  const stations = stationValues(t, characters);
  if (!stations) return null;
  const total = stations.reduce((sum, row) => sum + row.value, 0);
  const tiles = stations.map((row): TreemapTile => ({
    key: row.key,
    label: row.label,
    value: row.value,
    text: formatIskCompact(row.value),
    color: 's1',
  }));
  return {
    treemap: {
      kind: 'treemap',
      items: foldTail(tiles, TREEMAP_TILES, (rest) => {
        const value = rest.reduce((sum, tile) => sum + tile.value, 0);
        return {
          key: 'other',
          label: t(`${C}.otherSteps`, { count: rest.length }),
          value,
          text: formatIskCompact(value),
          color: 'neutral',
        };
      }),
      note: joinNotes(t(`${N}.chart.byStation`), asOf),
      summary: t(`${N}.chart.treemapSummary`, {
        stations: stations.map((row) => `${row.label} ${formatIskCompact(row.value)}`).join(', '),
      }),
    },
    table: {
      columns: [
        { key: 'station', label: t(`${N}.col.station`), priority: 0 },
        { key: 'value', label: t(`${N}.col.value`), align: 'end', priority: 1 },
        { key: 'share', label: t(`${N}.col.share`), align: 'end', priority: 2 },
      ],
      rows: stations.map((row) => ({
        key: row.key,
        cells: [
          row.label,
          { text: formatIskCompact(row.value), iskAmount: row.value },
          shareCell(row.value, total),
        ],
      })),
    },
  };
}
