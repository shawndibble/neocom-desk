import type { DeadlineSeverity } from '@/engine/character/severity';
import { ORDER_PROBLEMS, type OrderProblem } from '@/engine/market/orderProblems';
import type { OpenOrderRow } from '@/features/market/openOrdersModel';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatCountdown } from '@/lib/duration';
import { formatSignedPercent } from '@/lib/formatSignedPercent';
import { openHref } from '@/lib/highlightParam';
import { formatIskCompact } from '@/lib/isk';
import type { ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { besideTable } from '../tableModel';
import { UNKNOWN } from './builderKit';
import type { TableCell, TableModel, TableRowModel } from './types';
import type { Translate } from '@/lib/translate';

const W = 'overview.widgets';

export function ordersListed(rows: readonly OpenOrderRow[]): number {
  return rows.reduce((sum, row) => (row.isBuyOrder ? sum : sum + row.iskTiedUp), 0);
}

const PROBLEM_TONE: Record<OrderProblem, DeadlineSeverity> = {
  belowFloor: 'critical',
  undercutStation: 'warning',
  undercutSystem: 'warning',
  undercutRegion: 'warning',
  outbid: 'warning',
  expiringOrStale: 'watch',
  turnInPays: 'clear',
  healthy: 'clear',
};

const PROBLEM_RANK = new Map(ORDER_PROBLEMS.map((problem, i) => [problem, i]));

export function signedPercent(row: OpenOrderRow): string {
  const best = row.station.bestPrice;
  if (best === null) return UNKNOWN;
  return formatSignedPercent(row.price >= best ? row.station.gapPct : -row.station.gapPct);
}

function vsBestSort(row: OpenOrderRow): number | undefined {
  const best = row.station.bestPrice;
  if (best === null) return undefined;
  const gap = Math.round(row.station.gapPct * 10) / 10;
  return row.price >= best ? gap : -gap;
}

function vsBestCell(row: OpenOrderRow): TableCell {
  const text = signedPercent(row);
  return row.station.beatsMe ? { text, tone: 'bad' } : text;
}

export function shortStation(t: Translate, name: string | null): string {
  return name === null ? t(`${W}.orders.stationUnknown`) : (name.split(' - ')[0] ?? name);
}

function expiresIn(t: Translate, row: OpenOrderRow, now: number): string {
  if (row.expiry === null) return UNKNOWN;
  if (row.expiry.expired || row.expiry.expiresAt <= now) return t(`${W}.orders.expired`);
  return formatCountdown((row.expiry.expiresAt - now) / 1000);
}

export const ORDERS_PAGE = '/market/orders';

export function ordersTable(
  t: Translate,
  rows: readonly OpenOrderRow[],
  now: number,
  slots: { used: number; total: number } | null,
  issuedBy: ReadonlyMap<number, string> | null = null,
  page = ORDERS_PAGE
): TableModel {
  const sorted = [...rows].sort(
    (a, b) =>
      (PROBLEM_RANK.get(a.problem) ?? 99) - (PROBLEM_RANK.get(b.problem) ?? 99) ||
      b.iskTiedUp - a.iskTiedUp ||
      a.orderId - b.orderId
  );
  const tableRows: TableRowModel[] = sorted.map((row) => ({
    key: String(row.orderId),
    cells: [
      `${row.typeName} ×${formatCompactNumber(row.volumeRemain)}`,
      t(`${W}.orders.${row.isBuyOrder ? 'sideBuy' : 'sideSell'}`),
      { text: formatCompactNumber(row.price), iskAmount: row.price },
      vsBestCell(row),
      expiresIn(t, row, now),
      { text: formatIskCompact(row.iskTiedUp), iskAmount: row.iskTiedUp },
      shortStation(t, row.stationName),
    ],
    sort: [
      row.typeName,
      t(`${W}.orders.${row.isBuyOrder ? 'sideBuy' : 'sideSell'}`),
      row.price,
      vsBestSort(row),
      row.expiry?.expiresAt,
      row.iskTiedUp,
      row.stationName === null ? undefined : shortStation(t, row.stationName),
    ],
    tone: PROBLEM_TONE[row.problem],
    to: openHref(page, row.orderId),
  }));
  if (issuedBy) {
    tableRows.forEach((tableRow, i) => {
      const name = issuedBy.get(sorted[i]!.orderId);
      tableRow.cells.splice(-1, 0, name ?? UNKNOWN);
      tableRow.sort?.splice(-1, 0, name);
    });
  }
  const columns: TableModel['columns'] = [
    {
      key: 'item',
      label: t(`${W}.orders.col.item`),
      sortable: true,
      priority: 0,
      nameFloor: true,
    },
    {
      key: 'side',
      label: t(`${W}.orders.col.side`),
      sortable: true,
      priority: 4,
      hideNarrow: true,
    },
    {
      key: 'price',
      label: t(`${W}.orders.col.price`),
      sortable: true,
      align: 'end',
      priority: 2,
    },
    {
      key: 'vsBest',
      label: t(`${W}.orders.col.vsBest`),
      sortable: true,
      align: 'end',
      priority: 1,
    },
    {
      key: 'expires',
      label: t(`${W}.orders.col.expires`),
      sortable: true,
      align: 'end',
      priority: 3,
    },
    {
      key: 'tiedUp',
      label: t(`${W}.orders.col.tiedUp`),
      sortable: true,
      align: 'end',
      priority: 6,
      hideNarrow: true,
    },
    {
      key: 'station',
      label: t(`${W}.orders.col.station`),
      sortable: true,
      priority: 5,
      hideNarrow: true,
    },
  ];
  if (issuedBy) {
    columns.splice(-1, 0, {
      key: 'issuedBy',
      label: t(`${W}.orders.col.issuedBy`),
      sortable: true,
      priority: 5,
      hideNarrow: true,
    });
    const station = columns[columns.length - 1]!;
    columns[columns.length - 1] = { ...station, priority: 7 };
  }
  return {
    columns,
    rows: tableRows,
    pageable: true,
    footer: slots ? t(`${W}.orders.slots`, slots) : undefined,
  };
}

export function ordersChartTables(
  table: TableModel,
  charts: Partial<Record<WidgetSize, ChartModel>> | undefined
): Partial<Record<WidgetSize, TableModel>> {
  const beside = besideTable(table, { omit: ['vsBest', 'side', 'station'], fitWidth: true });
  return { L: beside, ...(charts?.F === undefined && { F: beside }) };
}
