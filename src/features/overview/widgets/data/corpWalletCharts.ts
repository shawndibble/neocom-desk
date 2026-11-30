import type { WalletJournalEntry } from '@/esi/endpoints';
import { dailyWalletFromJournal } from '@/engine/netWorth/series';
import { utcDay } from '@/engine/localDay';
import { formatIskCompact } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import type { ChartModel, SingleChartModel } from '../charts/types';
import { joinNotes, sizeLadder } from './builderKit';
import { walletArea } from './chartBuilders';
import { dailyBalanceSeries } from './chartSeries';
import type { CorpJournalLine } from './corpFeeds';
import { balanceBridge, flowLadder, flowWindow, groupFlowTables } from './moneyCharts';
import type { KindView } from './types';

export function corpJournalEntries(lines: readonly CorpJournalLine[]): WalletJournalEntry[] {
  return lines.map((line, i) => ({
    id: line.id ?? i,
    date: new Date(line.atMs).toISOString(),
    ref_type: line.refType,
    description: '',
    amount: line.amount,
    ...(line.balance !== undefined && { balance: line.balance }),
  }));
}

export interface CorpFlowInput {
  t: Translate;
  now: number;
  range: number;
  journal: readonly CorpJournalLine[];
  balance: number | null;
  division: string;
  bars: ChartModel | undefined;
}

export function corpFlowLadder({
  t,
  now,
  range,
  journal,
  balance,
  division,
  bars,
}: CorpFlowInput): Pick<KindView, 'charts' | 'besideTables' | 'belowTables'> {
  const entries = corpJournalEntries(journal);
  const window = flowWindow(t, entries, now, range);
  const bridge = balance === null ? null : balanceBridge(window.entries, balance);
  const series = dailyBalanceSeries(dailyWalletFromJournal(entries), utcDay(now), range);
  const area = walletArea(t, series, formatIskCompact);
  const K = 'overview.widgets.corpCashFlow';
  const notedPart = (chart: SingleChartModel): SingleChartModel => ({
    ...chart,
    note: chart.note
      ? joinNotes(chart.note, t(`${K}.divisionAfter`, { division }))
      : t(`${K}.divisionOnly`, { division }),
  });
  const noted = (chart: ChartModel): ChartModel =>
    chart.kind === 'pair' ? { ...chart, second: notedPart(chart.second) } : notedPart(chart);
  const { L, F } = flowLadder(window, bridge);
  const tagged = (chart: ChartModel | null | undefined) => chart && noted(chart);
  return {
    charts: sizeLadder({
      S: tagged(area ?? bars),
      M: tagged(bars),
      L: tagged(L),
      F: tagged(F),
    }),
    ...groupFlowTables(window),
  };
}
