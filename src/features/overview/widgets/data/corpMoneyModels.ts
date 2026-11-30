import { DAY_MS } from '@/lib/age';
import { dailyOutgoings, runwayDays, VITALS_WINDOW_DAYS } from '@/engine/corp/vitals';
import { humanizeRefType } from '@/features/character/format';
import { formatIskCompact, formatIskCompactSigned } from '@/lib/isk';
import { formatSignedPercent } from '@/lib/formatSignedPercent';
import { formatNumber } from '@/lib/numberLocale';
import { besideTable } from '../tableModel';
import { blank, corpUnreadable, statusOf, UNKNOWN, type Builder } from './builderKit';
import { walletBalancesAcross } from '@/engine/corp/acrossCorps';
import { shareText } from '@/lib/share';
import { corpCell, fractionBar, shareCell, signedCell } from './cellKit';
import { corpReads, flagPartlyFailed, oldestRead } from './corpAcrossKit';
import { hbarsFromRows } from './chartBuilders';
import { backwardBucketSums } from './chartSeries';
import { corpFlowLadder } from './corpWalletCharts';
import { signTone } from '@/lib/share';
import { rollingTips, rollingTitles } from './chartTips';
import type { CorpJournalLine, CorpWalletFeed } from './corpFeeds';
import type { BarsChartModel } from '../charts/types';
import type {
  BuildContext,
  Feeds,
  FeedState,
  KindView,
  NumberModel,
  TableCell,
  TableModel,
} from './types';
import type { Translate } from '@/lib/translate';

const TO = '/corp/wallet';
const W = 'overview.widgets';
const RUNWAY_WARNING_DAYS = 30;

function notReady(
  feed: FeedState<CorpWalletFeed> | undefined,
  t: Translate
): { data: CorpWalletFeed } | { view: KindView } {
  const data = feed?.data ?? null;
  if (!data) return { view: blank(TO, statusOf(feed)) };
  if (!data.readable) return { view: corpUnreadable(TO, feed, data.needsReauth, t) };
  return { data };
}

function withFeed(view: KindView, data: CorpWalletFeed): KindView {
  return { ...view, fetchedAt: data.fetchedAt, fromCache: data.fromCache };
}

const iskCell = (value: number): TableCell => ({ text: formatIskCompact(value), iskAmount: value });

function directionCell(value: number, tone: 'good' | 'bad'): TableCell {
  const text = formatIskCompact(value);
  return value > 0 ? { text, tone } : text;
}

function coveredDays(journal: readonly CorpJournalLine[], now: number): number {
  if (journal.length === 0) return 0;
  const oldest = journal.reduce((min, entry) => Math.min(min, entry.atMs), Infinity);
  return Math.max(1, Math.ceil((now - oldest) / DAY_MS));
}

const inRange = (journal: readonly CorpJournalLine[], now: number, range: number) =>
  journal.filter((entry) => entry.atMs > now - range * DAY_MS && entry.atMs <= now);

function divisionsView(feed: FeedState<CorpWalletFeed> | undefined, t: Translate): KindView {
  const ready = notReady(feed, t);
  if ('view' in ready) return ready.view;
  const { data } = ready;
  const K = `${W}.corpWallet`;
  const total = data.divisions.reduce((sum, d) => sum + d.balance, 0);
  const all = data.divisions.map((d) => ({
    ...d,
    label: d.name ?? t('corp.vitals.division', { division: d.division }),
  }));
  const named = all.filter((d) => d.name || d.balance !== 0);
  const unused = all.length - named.length;
  const biggest = [...named].sort((a, b) => b.balance - a.balance)[0];
  const biggestShare = biggest ? fractionBar(biggest.balance, total) : undefined;

  const number: NumberModel = {
    value: formatIskCompact(total),
    iskAmount: total,
    tone: 'clear',
    secondary:
      biggest && biggestShare !== undefined && named.length > 1
        ? {
            text: t(`${K}.biggest`, {
              name: biggest.label,
              share: Math.round(biggestShare * 100),
            }),
          }
        : undefined,
  };
  const table: TableModel = {
    columns: [
      { key: 'division', label: t(`${K}.col.division`), priority: 0 },
      { key: 'balance', label: t(`${K}.col.balance`), align: 'end', priority: 1 },
      { key: 'share', label: t(`${K}.col.share`), align: 'end', priority: 2 },
    ],
    rows: named.map((d) => ({
      key: String(d.division),
      to: `${TO}?division=${d.division}`,
      cells: [d.label, iskCell(d.balance), shareCell(d.balance, total, UNKNOWN)],
    })),
    footer: unused > 0 ? t(`${K}.unused`, { count: unused }) : undefined,
  };
  return withFeed(
    {
      ...blank(TO, statusOf(feed, { isEmpty: named.length === 0 })),
      number,
      table,
      summary: t(`${K}.summary`, { isk: formatIskCompact(total), count: all.length }),
      chart:
        total > 0
          ? (hbarsFromRows(
              t,
              named
                .filter((d) => d.balance > 0)
                .map((d) => {
                  const share = d.balance / total;
                  return {
                    key: String(d.division),
                    label: d.label,
                    value: d.balance,
                    share,
                    text: formatIskCompact(d.balance),
                    cells: [shareText(d.balance, total)],
                    to: `${TO}?division=${d.division}`,
                  };
                }),
              t(`${K}.chartNote`)
            ) ?? undefined)
          : undefined,
    },
    data
  );
}

function walletAcross(feeds: Feeds, { t }: Pick<BuildContext, 't'>): KindView {
  const K = `${W}.corpWallet`;
  const across = corpReads(feeds.corpWalletAll, TO, t, (feed) => divisionsView(feed, t));
  if ('view' in across) return across.view;
  const { reads, data } = across;
  const { rows, total } = walletBalancesAcross(
    reads.map(({ corporationId, feed }) => ({
      corporationId,
      masterDivision: feed.journalDivision,
      divisions: feed.divisions,
    }))
  );
  const labelOf = new Map(reads.map((read) => [read.corporationId, read.label]));
  const label = (corporationId: number) => labelOf.get(corporationId)!;
  const table: TableModel = {
    columns: [
      { key: 'corp', label: t(`${K}.col.corp`), priority: 0 },
      { key: 'master', label: t(`${K}.col.master`), align: 'end', priority: 2 },
      { key: 'total', label: t(`${K}.col.total`), align: 'end', priority: 1 },
    ],
    rows: rows.map((row) => ({
      key: String(row.corporationId),
      to: TO,
      cells: [corpCell(label(row.corporationId)), iskCell(row.master), iskCell(row.total)],
    })),
    footer: t(`${K}.balancesOnly`, { isk: formatIskCompact(total) }),
  };
  return flagPartlyFailed(
    {
      ...blank(TO, statusOf(feeds.corpWalletAll)),
      ...oldestRead(reads),
      number: {
        value: formatIskCompact(total),
        iskAmount: total,
        tone: 'clear',
        secondary: { text: t(`${K}.acrossCorps`, { count: rows.length }) },
      },
      rows: rows.map((row) => ({
        key: String(row.corporationId),
        title: label(row.corporationId).ticker,
        detail: label(row.corporationId).name,
        value: formatIskCompact(row.total),
        iskAmount: row.total,
        tone: 'clear',
      })),
      table,
      summary: t(`${K}.summaryAcross`, { isk: formatIskCompact(total), count: rows.length }),
      chart:
        total > 0
          ? (hbarsFromRows(
              t,
              rows
                .filter((row) => row.total > 0)
                .map((row) => {
                  const share = row.total / total;
                  return {
                    key: String(row.corporationId),
                    label: label(row.corporationId).ticker,
                    value: row.total,
                    share,
                    text: formatIskCompact(row.total),
                    cells: [shareText(row.total, total)],
                    to: TO,
                  };
                }),
              t(`${K}.chartNoteAcross`)
            ) ?? undefined)
          : undefined,
    },
    data.partlyFailed
  );
}

export const corpWallet: Builder = (feeds, ctx) =>
  ctx.scopeAll ? walletAcross(feeds, ctx) : divisionsView(feeds.corpWallet, ctx.t);

function cashFlowChart(
  t: Translate,
  now: number,
  income: number[],
  spending: number[],
  note: string,
  summary: string
): BarsChartModel | undefined {
  const C = 'widgetCharts.common';
  if (Math.max(...income, ...spending) <= 0) return undefined;
  const nets = income.map((v, i) => v - spending[i]!);
  const heads = rollingTips(t, 'day', nets.length, now);
  return {
    kind: 'bars',
    values: nets,
    gains: true,
    barLabels: nets.map((v) => (v === 0 ? '' : formatIskCompactSigned(v))),
    max: t(`${C}.max`, { value: formatIskCompact(Math.max(0, ...nets)) }),
    xStart: t(`${C}.daysAgo`, { count: nets.length }),
    xEnd: t(`${C}.today`),
    tips: nets.map((net, i) => ({
      ...heads[i]!,
      rows: [
        { label: t(`${C}.tip.income`), value: formatIskCompact(income[i]!), tone: 'good' },
        { label: t(`${C}.tip.spending`), value: formatIskCompact(spending[i]!), tone: 'bad' },
        { label: t(`${C}.tip.net`), value: formatIskCompactSigned(net), tone: signTone(net) },
      ],
    })),
    note,
    summary,
  };
}

export const corpCashFlow: Builder = (feeds, { t, now, range }) => {
  const ready = notReady(feeds.corpWallet, t);
  if ('view' in ready) return ready.view;
  const { data } = ready;
  const K = `${W}.corpCashFlow`;
  const base = blank(TO, statusOf(feeds.corpWallet));

  if (data.journal === null) {
    return withFeed(
      {
        ...base,
        number: { value: UNKNOWN, tone: 'clear', notes: [t(`${K}.unavailable`)] },
        summary: t(`${K}.unavailable`),
      },
      data
    );
  }

  const lines = inRange(data.journal, now, range);
  const covered = coveredDays(data.journal, now);
  const days = Math.max(1, Math.min(range, covered));
  const bucket = (value: (line: CorpJournalLine) => number) =>
    backwardBucketSums(lines, (l) => l.atMs, value, now, DAY_MS, days);
  const income = bucket((l) => Math.max(0, l.amount));
  const spending = bucket((l) => Math.max(0, -l.amount));
  const net = lines.reduce((sum, l) => sum + l.amount, 0);
  const totalIn = income.reduce((a, b) => a + b, 0);
  const totalOut = spending.reduce((a, b) => a + b, 0);

  const master = data.divisions.find((d) => d.division === data.journalDivision);
  const balance = master?.balance ?? 0;
  const runway = runwayDays(balance, dailyOutgoings(data.journal, now));
  const runwayDaysWhole = runway === null ? null : Math.floor(runway);
  const netPositive =
    inRange(data.journal, now, VITALS_WINDOW_DAYS).reduce((sum, l) => sum + l.amount, 0) > 0;

  const showNetPositive = netPositive && range === VITALS_WINDOW_DAYS;
  const notes: string[] = [];
  if (range !== VITALS_WINDOW_DAYS && !netPositive) {
    notes.push(t(`${K}.runwayWindow`, { count: VITALS_WINDOW_DAYS }));
  }
  const coverage = range > covered ? t(`${K}.coverage`, { count: covered }) : undefined;
  if (coverage) notes.push(coverage);

  const titles = rollingTitles(t, 'day', days);
  const table: TableModel = {
    columns: [
      { key: 'day', label: t(`${K}.col.day`), priority: 0 },
      { key: 'net', label: t(`${K}.col.net`), align: 'end', priority: 1 },
      { key: 'in', label: t(`${K}.col.in`), align: 'end', priority: 2 },
      { key: 'out', label: t(`${K}.col.out`), align: 'end', priority: 3 },
    ],
    rows: income
      .map((_, i) => ({
        key: String(days - 1 - i),
        cells: [
          titles[i]!,
          signedCell(formatIskCompactSigned(income[i]! - spending[i]!), income[i]! - spending[i]!),
          directionCell(income[i]!, 'good'),
          directionCell(spending[i]!, 'bad'),
        ] as TableCell[],
      }))
      .reverse(),
    footer: coverage,
  };
  const summary = t(`${K}.summary`, {
    isk: formatIskCompactSigned(net),
    count: days,
    income: formatIskCompact(totalIn),
    spending: formatIskCompact(totalOut),
  });

  const bars = cashFlowChart(t, now, income, spending, t(`${K}.chartNote`), summary);
  return withFeed(
    {
      ...blank(TO, statusOf(feeds.corpWallet, { isEmpty: lines.length === 0 })),
      number: {
        value: formatIskCompactSigned(net),
        iskAmount: net,
        unit: t(`${K}.unit`),
        tone: 'clear',
        secondary: showNetPositive
          ? { text: t(`${K}.netPositive`, { count: VITALS_WINDOW_DAYS }) }
          : netPositive
            ? undefined
            : runwayDaysWhole === null
              ? { text: t(`${K}.runwayUnknown`) }
              : {
                  text: t(`${K}.runway`, { count: runwayDaysWhole }),
                  tone: runwayDaysWhole < RUNWAY_WARNING_DAYS ? 'caution' : undefined,
                },
        notes: notes.length > 0 ? notes : undefined,
      },
      table,
      summary,
      chart: bars,
      ...corpFlowLadder({
        t,
        now,
        range,
        journal: data.journal,
        balance: master ? master.balance : null,
        division: master?.name ?? t('corp.vitals.division', { division: data.journalDivision }),
        bars,
      }),
    },
    data
  );
};

function incomeBySource(
  lines: readonly CorpJournalLine[]
): Map<string, { amount: number; entries: number }> {
  const bySource = new Map<string, { amount: number; entries: number }>();
  for (const line of lines) {
    if (line.amount <= 0) continue;
    const source = bySource.get(line.refType) ?? { amount: 0, entries: 0 };
    bySource.set(line.refType, {
      amount: source.amount + line.amount,
      entries: source.entries + 1,
    });
  }
  return bySource;
}

function sourceLabel(t: Translate, refType: string): string {
  return t(`${W}.corpIncome.refType.${refType}`, { defaultValue: humanizeRefType(refType) });
}

export const corpIncome: Builder = (feeds, { t, now, range }) => {
  const ready = notReady(feeds.corpWallet, t);
  if ('view' in ready) return ready.view;
  const { data } = ready;
  const K = `${W}.corpIncome`;

  if (data.journal === null) {
    return withFeed(
      {
        ...blank(TO, statusOf(feeds.corpWallet)),
        number: { value: UNKNOWN, tone: 'clear', notes: [t(`${K}.unavailable`)] },
        summary: t(`${K}.unavailable`),
      },
      data
    );
  }

  const bySource = incomeBySource(inRange(data.journal, now, range));
  const sources = [...bySource.entries()]
    .map(([refType, { amount, entries }]) => ({
      refType,
      amount,
      entries,
      label: sourceLabel(t, refType),
    }))
    .sort((a, b) => b.amount - a.amount || a.refType.localeCompare(b.refType));
  const total = sources.reduce((sum, s) => sum + s.amount, 0);
  const top = sources[0];

  const covered = coveredDays(data.journal, now);
  const coverage = range > covered ? t(`${K}.coverage`, { count: covered }) : undefined;
  const days = Math.max(1, Math.min(range, covered));
  const previous =
    covered >= range * 2
      ? incomeBySource(inRange(data.journal, now - range * DAY_MS, range))
      : null;
  const changeCell = (refType: string, amount: number): TableCell => {
    const before = previous?.get(refType)?.amount ?? 0;
    if (previous === null || before <= 0) return UNKNOWN;
    const change = amount / before - 1;
    return signedCell(formatSignedPercent(change * 100), change);
  };

  const table: TableModel = {
    fitWidth: true,
    columns: [
      { key: 'source', label: t(`${K}.col.source`), priority: 0, minWidth: 112 },
      { key: 'amount', label: t(`${K}.col.amount`), align: 'end', priority: 1, minWidth: 72 },
      { key: 'share', label: t(`${K}.col.share`), align: 'end', priority: 2, minWidth: 64 },
      { key: 'perDay', label: t(`${K}.col.perDay`), align: 'end', priority: 3, minWidth: 80 },
      { key: 'change', label: t(`${K}.col.change`), align: 'end', priority: 4, minWidth: 72 },
      { key: 'entries', label: t(`${K}.col.entries`), align: 'end', priority: 5, minWidth: 72 },
    ],
    rows: sources.map((s) => ({
      key: s.refType,
      cells: [
        s.label,
        iskCell(s.amount),
        shareCell(s.amount, total, UNKNOWN),
        iskCell(s.amount / days),
        changeCell(s.refType, s.amount),
        formatNumber(s.entries),
      ],
    })),
    footer: coverage,
  };
  const shown = previous === null ? besideTable(table, { omit: ['change'] }) : table;
  const beside = besideTable(shown, { omit: ['amount', 'share'], fitWidth: true });
  return withFeed(
    {
      ...blank(TO, statusOf(feeds.corpWallet, { isEmpty: sources.length === 0 })),
      number: {
        value: formatIskCompact(total),
        iskAmount: total,
        unit: t(`${K}.unit`),
        tone: 'clear',
        secondary: top
          ? {
              text: t(`${K}.top`, {
                name: top.label,
                share: Math.round((top.amount / total) * 100),
              }),
            }
          : undefined,
        notes: coverage ? [coverage] : undefined,
      },
      table: shown,
      besideTables: { L: beside, F: beside },
      summary: t(`${K}.summary`, {
        isk: formatIskCompact(total),
        days: range,
        count: sources.length,
      }),
      chart:
        hbarsFromRows(
          t,
          sources.map((s) => {
            const share = s.amount / total;
            return {
              key: s.refType,
              label: s.label,
              value: s.amount,
              share,
              text: shareText(s.amount, total),
            };
          }),
          t(`${K}.chartNote`)
        ) ?? undefined,
    },
    data
  );
};
