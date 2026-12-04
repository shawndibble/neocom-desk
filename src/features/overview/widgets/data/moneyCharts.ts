import type { WalletJournalEntry } from '@/esi/endpoints';
import type { JournalBreakdown } from '@/features/character/walletJournalFilter';
import { journalRefKey } from '@/engine/journalNetting';
import { shiftUtcDate, utcDay, utcDayOf } from '@/engine/localDay';
import { formatIskCompact, formatIskCompactSigned } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import type {
  CalendarHeatmapChartModel,
  ChartModel,
  WaterfallChartModel,
  WaterfallStep,
} from '../charts/types';
import { pairOf } from '../charts/pair';
import { waterfallBaseline } from '../charts/waterfallGeometry';
import type { WidgetSize } from '../kinds';
import { calendarFrame } from './calendarFrame';
import { journalCoverageDays, withinRange } from './chartSeries';
import { dayTitle } from './chartTips';
import { foldTail, sizeLadder, UNKNOWN } from './builderKit';
import { besideTable } from '../tableModel';
import { DAY_MS } from '@/lib/age';
import { formatNumber } from '@/lib/numberLocale';
import { flowBars, flowRowsTable } from './moneyModels';
import { shareText } from '@/lib/share';
import { signedCell } from './cellKit';
import type { KindView, TableCell, TableModel, TableRowModel } from './types';

const G = 'widgetCharts.wallet';
const C = 'widgetCharts.common';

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
  | 'rewards'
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
  office_rental_fee: 'fees',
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
  ['campaign_objective_', 'rewards'],
  ['insurgency_', 'rewards'],
  ['freelance_jobs_reward', 'rewards'],
  ['daily_goal_payouts', 'rewards'],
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

interface FlowPart {
  key: string;
  group: RefGroup;
  delta: number;
}

const bySize = (a: FlowPart, b: FlowPart) => Math.abs(b.delta) - Math.abs(a.delta);

function flowParts(flows: readonly GroupFlow[]): FlowPart[] {
  return flows.flatMap((flow): FlowPart[] =>
    flow.group === 'other'
      ? flow.net === 0
        ? []
        : [{ key: 'other', group: 'other', delta: flow.net }]
      : [
          ...(flow.income > 0
            ? [{ key: `${flow.group}.in`, group: flow.group, delta: flow.income }]
            : []),
          ...(flow.expense > 0
            ? [{ key: `${flow.group}.out`, group: flow.group, delta: -flow.expense }]
            : []),
        ]
  );
}

function waterfallSteps(t: Translate, flows: readonly GroupFlow[], maxSteps: number) {
  const parts = flowParts(flows);
  const ranked = [
    ...parts.filter((part) => part.group !== 'other').sort(bySize),
    ...parts.filter((part) => part.group === 'other'),
  ];
  const folded = foldTail(ranked, maxSteps, (rest): FlowPart => ({
    key: 'other',
    group: 'other',
    delta: rest.reduce((sum, part) => sum + part.delta, 0),
  }));
  const step = ({ key, group, delta }: FlowPart): WaterfallStep => ({
    key,
    label: t(`${G}.group.${group}`),
    delta,
    text: formatIskCompactSigned(delta),
  });
  const other = folded.find((part) => part.group === 'other');
  return [
    ...folded
      .filter((part) => part.group !== 'other')
      .sort((a, b) => Number(b.delta > 0) - Number(a.delta > 0) || bySize(a, b))
      .map(step),
    ...(other && other.delta !== 0 ? [step(other)] : []),
  ];
}

const padded = (table: TableModel, cells: readonly TableCell[]): TableCell[] => [
  ...cells,
  ...Array.from({ length: table.columns.length - cells.length }, () => ''),
];

export function groupTable(window: FlowWindow, bridge: BalanceBridge | null = null): TableModel {
  const { t, entries } = window;
  const table = flowRowsTable(
    t,
    { key: 'group', label: t(`${G}.col.group`) },
    groupFlows(entries)
      .sort(byMoved)
      .map((flow) => ({ ...flow, key: flow.group, label: t(`${G}.group.${flow.group}`) }))
  );
  if (!bridge || table.rows.length === 0) return table;
  const balanceRow = (key: string, label: string, value: number): TableRowModel => ({
    key,
    cells: padded(table, [label, { text: formatIskCompact(value), iskAmount: value }]),
  });
  const unlisted: TableRowModel[] =
    bridge.unlisted === 0
      ? []
      : [
          {
            key: 'unlisted',
            cells: padded(table, [
              { text: t(`${G}.group.unlisted`), hint: t(`${G}.unlistedHint`) },
              signedCell(formatIskCompactSigned(bridge.unlisted), bridge.unlisted),
            ]),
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

const byMoved = (a: GroupFlow, b: GroupFlow) => b.income + b.expense - (a.income + a.expense);

function groupFlowTable(window: FlowWindow): TableModel {
  const { t, entries, all, now, range } = window;
  const before =
    journalCoverageDays(all, now) >= range * 2
      ? new Map(
          groupFlows(withinRange(all, now - range * DAY_MS, range)).map((flow) => [
            flow.group,
            flow.net,
          ])
        )
      : null;
  const counts = new Map<RefGroup, number>();
  for (const entry of entries) {
    if ((entry.amount ?? 0) === 0) continue;
    const group = refGroup(journalRefKey(entry));
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  const changeCell = (flow: GroupFlow): TableCell => {
    if (before === null) return UNKNOWN;
    const change = flow.net - (before.get(flow.group) ?? 0);
    return signedCell(formatIskCompactSigned(change), change);
  };
  const flows = groupFlows(entries).sort(byMoved);
  const moved = flows.reduce((sum, flow) => sum + flow.income + flow.expense, 0);
  const perDay = (flow: GroupFlow): TableCell => {
    const daily = flow.net / Math.max(1, range);
    return signedCell(formatIskCompactSigned(daily), daily);
  };
  const table: TableModel = {
    columns: [
      { key: 'group', label: t(`${G}.col.group`), priority: 0 },
      { key: 'share', label: t(`${G}.col.shareMoved`), align: 'end', priority: 1 },
      { key: 'perDay', label: t(`${G}.col.perDay`), align: 'end', priority: 2 },
      { key: 'vsPrevious', label: t(`${G}.col.vsPrevious`), align: 'end', priority: 3 },
      { key: 'entries', label: t(`${G}.col.entries`), align: 'end', priority: 4 },
    ],
    rows: flows.map((flow) => ({
      key: flow.group,
      cells: [
        t(`${G}.group.${flow.group}`),
        shareText(flow.income + flow.expense, moved),
        perDay(flow),
        changeCell(flow),
        formatNumber(counts.get(flow.group) ?? 0),
      ],
    })),
    fitWidth: true,
  };
  return before === null ? besideTable(table, { omit: ['vsPrevious'] }) : table;
}

export function groupFlowTables(
  window: FlowWindow
): Pick<KindView, 'besideTables' | 'belowTables'> {
  const table = groupFlowTable(window);
  if (table.rows.length === 0) return {};
  return { besideTables: { L: table, F: table }, belowTables: { F: table } };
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
  const calendar = walletCalendar(window);
  const waterfall = walletWaterfall(window, WATERFALL_STEPS.F, bridge);
  const full = calendar && waterfall ? pairOf(calendar, waterfall) : (calendar ?? waterfall);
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
