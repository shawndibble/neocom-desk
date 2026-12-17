import { shareText } from '@/lib/share';
import { formatIskCompact } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import type {
  ChartColor,
  DonutChartModel,
  HBarsChartModel,
  StackChartModel,
} from '../charts/types';
import { sizeLadder } from './builderKit';
import { hbarsFromRows } from './chartBuilders';
import type { KindView } from './types';

const K = 'overview.widgets.corpSpending';
const SERIES: readonly ChartColor[] = ['s1', 's2', 's3', 's4', 's5'];
const STACK_LABELLED = 3;
const BAR_ROWS = 6;
const DONUT_PARTS = SERIES.length;

export interface SpendingChartRow {
  key: string;
  label: string;
  amount: number;
  share: number;
  previous: number | null;
}

function foldRows(
  t: Translate,
  rows: readonly SpendingChartRow[],
  keep: number
): { rows: SpendingChartRow[]; other: SpendingChartRow | null } {
  if (rows.length <= keep) return { rows: [...rows], other: null };
  const rest = rows.slice(keep - 1);
  return {
    rows: rows.slice(0, keep - 1),
    other: {
      key: 'other',
      label: t(`${K}.other`),
      amount: rest.reduce((sum, row) => sum + row.amount, 0),
      share: rest.reduce((sum, row) => sum + row.share, 0),
      previous: rest.every((row) => row.previous !== null)
        ? rest.reduce((sum, row) => sum + row.previous!, 0)
        : null,
    },
  };
}

const summaryOf = (t: Translate, note: string, items: readonly string[]) =>
  t('widgetCharts.common.listSummary', { note, items: items.join(', ') });

function stack(t: Translate, rows: readonly SpendingChartRow[], total: number): StackChartModel {
  const top = rows.slice(0, STACK_LABELLED);
  const rest = rows.slice(STACK_LABELLED);
  const restAmount = rest.reduce((sum, row) => sum + row.amount, 0);
  const part = (row: SpendingChartRow, color: ChartColor) => ({
    key: row.key,
    label: row.label,
    value: row.amount,
    text: shareText(row.amount, total),
    color,
  });
  const note = t(`${K}.chartNote`);
  return {
    kind: 'stack',
    parts: [
      ...top.map((row, i) => part(row, SERIES[i]!)),
      ...(rest.length > 0
        ? [
            {
              key: 'other',
              label: t(`${K}.other`),
              value: restAmount,
              text: shareText(restAmount, total),
              color: 'neutral' as const,
              unlabelled: true,
            },
          ]
        : []),
    ],
    note,
    summary: summaryOf(
      t,
      note,
      rows.map((row) => `${row.label} ${shareText(row.amount, total)}`)
    ),
  };
}

function bars(
  t: Translate,
  rows: readonly SpendingChartRow[],
  total: number,
  changeOf: (row: SpendingChartRow) => string,
  hasChange: boolean
): HBarsChartModel | null {
  const folded = foldRows(t, rows, BAR_ROWS);
  const shown = folded.other ? [...folded.rows, folded.other] : folded.rows;
  return hbarsFromRows(
    t,
    shown.map((row) => ({
      key: row.key,
      label: row.label,
      value: row.amount,
      share: row.share,
      text: shareText(row.amount, total),
      ...(row.key === 'other' && { color: 'neutral' as const }),
      ...(hasChange && { cells: [changeOf(row)] }),
    })),
    t(`${K}.chartNote`)
  );
}

function donut(t: Translate, rows: readonly SpendingChartRow[], total: number): DonutChartModel {
  const folded = foldRows(t, rows, DONUT_PARTS);
  const shown = folded.other ? [...folded.rows, folded.other] : folded.rows;
  const note = t(`${K}.chartNote`);
  return {
    kind: 'donut',
    parts: shown.map((row, i) => ({
      key: row.key,
      label: row.label,
      value: row.amount,
      text: formatIskCompact(row.amount),
      figure: '',
      color: row.key === 'other' ? 'neutral' : SERIES[i]!,
    })),
    centre: formatIskCompact(total),
    centreNote: t(`${K}.centreNote`),
    note,
    summary: summaryOf(
      t,
      note,
      rows.map((row) => `${row.label} ${shareText(row.amount, total)}`)
    ),
  };
}

export function spendingCharts(
  t: Translate,
  rows: readonly SpendingChartRow[],
  total: number,
  changeOf: (row: SpendingChartRow) => string,
  hasChange: boolean
): Pick<KindView, 'chart' | 'charts'> {
  if (rows.length === 0 || total <= 0) return {};
  const chart = donut(t, rows, total);
  return {
    chart,
    charts: sizeLadder({
      S: stack(t, rows, total),
      M: bars(t, rows, total, changeOf, hasChange),
      L: chart,
      F: chart,
    }),
  };
}
