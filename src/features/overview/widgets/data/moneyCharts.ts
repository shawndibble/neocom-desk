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
  WaterfallChartModel,
  WaterfallStep,
} from '../charts/types';
import type { WidgetSize } from '../kinds';
import { calendarFrame } from './calendarFrame';
import { journalCoverageDays, withinRange } from './chartSeries';
import { dayTitle } from './chartTips';
import { flowBars } from './moneyModels';

const G = 'overview.widgets.wallet.chart';
const C = 'overview.widgets.chart';

export const WATERFALL_STEPS = { L: 4, F: 7 } as const;
export const CALENDAR_MIN_DAYS = 28;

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

function groupNets(entries: readonly WalletJournalEntry[]): Map<RefGroup, number> {
  const nets = new Map<RefGroup, number>();
  for (const entry of entries) {
    const amount = entry.amount ?? 0;
    if (amount === 0) continue;
    const group = refGroup(journalRefKey(entry));
    nets.set(group, (nets.get(group) ?? 0) + amount);
  }
  return nets;
}

function waterfallSteps(t: Translate, nets: Map<RefGroup, number>, maxSteps: number) {
  const moved = [...nets].filter(([, net]) => net !== 0);
  const named = moved
    .filter(([group]) => group !== 'other')
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const room = moved.length > maxSteps ? maxSteps - 1 : maxSteps;
  const kept = named.slice(0, room);
  const keptGroups = new Set(kept.map(([group]) => group));
  const rest = moved.filter(([group]) => !keptGroups.has(group));
  const restNet = rest.reduce((sum, [, net]) => sum + net, 0);
  const ordered = [...kept].sort(
    (a, b) => Number(b[1] > 0) - Number(a[1] > 0) || Math.abs(b[1]) - Math.abs(a[1])
  );
  const step = (key: RefGroup, delta: number): WaterfallStep => ({
    key,
    label: t(`${G}.group.${key}`),
    delta,
    text: formatIskCompactSigned(delta),
  });
  const steps = ordered.map(([group, net]) => step(group, net));
  if (rest.length > 0 && restNet !== 0) steps.push(step('other', restNet));
  return steps;
}

export function walletWaterfall(window: FlowWindow, maxSteps: number): WaterfallChartModel | null {
  const { t, entries, note } = window;
  const nets = groupNets(entries);
  const steps = waterfallSteps(t, nets, maxSteps);
  if (steps.length === 0) return null;
  const net = [...nets.values()].reduce((sum, value) => sum + value, 0);
  return {
    kind: 'waterfall',
    steps,
    end: { label: t(`${G}.net`), value: net, text: formatIskCompactSigned(net) },
    note,
    summary: t(`${G}.waterfall.summary`, {
      net: formatIskCompactSigned(net),
      steps: steps.map((s) => `${s.label} ${s.text}`).join(', '),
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

export function flowLadder(window: FlowWindow): Partial<Record<WidgetSize, ChartModel>> {
  const large = walletWaterfall(window, WATERFALL_STEPS.L);
  const full = walletCalendar(window) ?? walletWaterfall(window, WATERFALL_STEPS.F);
  return { ...(large ? { L: large } : {}), ...(full ? { F: full } : {}) };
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

export function layerDonut(
  t: Translate,
  parts: readonly StackPart[],
  total: number,
  summary: string
): DonutChartModel | null {
  const sum = parts.reduce((acc, part) => acc + part.value, 0);
  if (sum <= 0) return null;
  return {
    kind: 'donut',
    parts: parts.map((part) => ({
      key: part.key,
      label: part.label,
      value: part.value > 0 ? Math.max(1, Math.round((part.value / sum) * 100)) : 0,
      color: part.color,
    })),
    centre: formatIskCompact(total),
    centreNote: t('overview.isk'),
    note: t('overview.widgets.netWorth.chart.donutNote'),
    summary,
  };
}
