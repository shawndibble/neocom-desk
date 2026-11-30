import type { StockBoardItem, StockBoardMarket } from '@/features/stockTargets/stockBoard';
import { formatNumber } from '@/lib/numberLocale';
import type { Translate } from '@/lib/translate';
import type { BulletChartModel, ChartModel } from '../charts/types';
import { BULLET_ROWS } from '../charts/sizing';
import type { WidgetSize } from '../kinds';
import { joinNotes, sizeLadder, STOCK_PATH } from './builderKit';
import { ratioBullets } from './chartBuilders';
import { marketName } from './moneyModels';
import type { TableModel } from './types';

const C = 'overview.widgets.chart.stock';
const W = 'overview.widgets.stock';

interface StockItemRow extends StockBoardItem {
  key: string;
  listId: string;
  label: string;
  fill: number;
  shortfall: number;
}

function itemRows(markets: readonly StockBoardMarket[]): StockItemRow[] {
  const stocked = markets.filter((market) => (market.items?.length ?? 0) > 0);
  const named = stocked.length > 1;
  return stocked
    .flatMap((market) =>
      (market.items ?? []).map((item) => ({
        ...item,
        key: `${market.listId}:${item.typeId}`,
        listId: market.listId,
        label: named ? `${item.name} · ${marketName(market.name)}` : item.name,
        fill: item.listed / item.target,
        shortfall: Math.max(0, item.target - item.listed),
      }))
    )
    .sort((a, b) => a.fill - b.fill || b.shortfall - a.shortfall || a.label.localeCompare(b.label));
}

const rowText = (t: Translate, row: StockItemRow): string =>
  t(`${C}.row`, {
    listed: formatNumber(row.listed),
    target: formatNumber(row.target),
    status: t(`${C}.${row.status}`),
  });

function bullets(
  t: Translate,
  rows: readonly StockItemRow[],
  all: number,
  only = false
): BulletChartModel {
  const ratio = ratioBullets(t, {
    rows: rows.map((row) => ({
      key: row.key,
      label: row.label,
      value: row.fill,
      color: row.status === 'out' || row.status === 'low' ? 'warning' : 'neutral',
      text: rowText(t, row),
    })),
    listed: rows.length,
    noteKey: `${C}.bullet.note`,
  });
  const described = rows.map((row) => `${row.label} ${rowText(t, row)}`).join(', ');
  return {
    ...ratio,
    note: joinNotes(
      ratio.note,
      !only && all > rows.length && t(`${C}.bullet.more`, { shown: rows.length, count: all })
    ),
    summary: only
      ? t(`${C}.bullet.mostShort`, { item: described })
      : t(`${C}.bullet.summary`, { count: all, items: described }),
  };
}

function itemTable(t: Translate, rows: readonly StockItemRow[]): TableModel {
  const end = 'end' as const;
  return {
    columns: [
      { key: 'item', label: t(`${W}.col.item`), priority: 0, nameFloor: true },
      { key: 'toSource', label: t(`${W}.col.toSource`), align: end, priority: 1 },
      { key: 'ready', label: t(`${W}.col.ready`), align: end, priority: 2 },
      { key: 'inJobs', label: t(`${W}.col.inJobs`), align: end, priority: 3 },
      { key: 'listed', label: t(`${W}.col.listed`), align: end, priority: 4 },
      { key: 'target', label: t(`${W}.col.target`), align: end, priority: 5 },
    ],
    rows: rows.map((row) => ({
      key: row.key,
      cells: [
        row.label,
        formatNumber(row.toSource),
        formatNumber(row.fromHangar),
        formatNumber(row.fromJobs),
        formatNumber(row.listed),
        formatNumber(row.target),
      ],
      sort: [row.label, row.toSource, row.fromHangar, row.fromJobs, row.listed, row.target],
      tone: row.status === 'out' ? 'critical' : row.status === 'low' ? 'warning' : 'clear',
      to: `${STOCK_PATH}/${encodeURIComponent(row.listId)}`,
      info: { typeId: row.typeId },
    })),
  };
}

export function stockCharts(
  t: Translate,
  markets: readonly StockBoardMarket[]
): {
  charts?: Partial<Record<WidgetSize, ChartModel>>;
  chartTables?: Partial<Record<WidgetSize, TableModel>>;
} {
  const rows = itemRows(markets);
  if (rows.length === 0) return {};
  const every = bullets(t, rows.slice(0, BULLET_ROWS), rows.length);
  const table = itemTable(t, rows);
  return {
    charts: sizeLadder({
      S: bullets(t, rows.slice(0, 1), rows.length, true),
      M: every,
      L: every,
      F: every,
    }),
    chartTables: { L: table, F: table },
  };
}
