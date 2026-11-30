import type { WidgetSize } from '../kinds';
import type { BesideSize, KindView, TableModel } from '../data/types';
import { columnSize } from '../tableModel';
import type { ChartModel } from './types';

export const hbarRows = (size: WidgetSize): number => (size === 'S' ? 3 : 6);
export const sparkRows = (size: WidgetSize): number =>
  size === 'S' ? 2 : size === 'M' ? 4 : size === 'L' ? 8 : 12;
export const donutSize = (size: WidgetSize): number => (size === 'S' ? 72 : 96);
export const ganttRows = (size: WidgetSize): number =>
  size === 'S' ? 3 : size === 'M' ? 5 : size === 'L' ? 8 : 10;
export const agendaRows = (size: WidgetSize): number =>
  size === 'S' ? 3 : size === 'M' ? 6 : size === 'L' ? 8 : 10;
export const RING_SIZE = 64;
export const TREEMAP_TILES = 8;
export const BULLET_ROWS = 6;

const WIDE_KINDS: ReadonlySet<ChartModel['kind']> = new Set([
  'timeline',
  'punchcard',
  'route',
  'multiples',
  'pair',
]);

export const isWide = (model: ChartModel): boolean => WIDE_KINDS.has(model.kind);

export const chartSize = (size: WidgetSize, phone: boolean): WidgetSize =>
  phone && size === 'F' ? 'L' : size;

export const chartFor = (
  view: Pick<KindView, 'chart' | 'charts'>,
  size: WidgetSize,
  phone: boolean
): ChartModel | undefined => view.charts?.[chartSize(size, phone)] ?? view.chart;

export interface ChartLayout {
  chart: ChartModel;
  table: TableModel | null;
  placement: 'beside' | 'below' | null;
  columnsSize: WidgetSize;
}

const withRows = (table: TableModel | undefined): TableModel | null =>
  table && table.rows.length > 0 ? table : null;

const besideSize = (size: WidgetSize): size is BesideSize => size === 'L' || size === 'F';

export function chartLayout(view: KindView, size: WidgetSize, phone: boolean): ChartLayout | null {
  const drawn = chartSize(size, phone);
  const chart = chartFor(view, size, phone);
  if (!chart) return null;
  const none = { chart, table: null, placement: null, columnsSize: columnSize(size, phone) };
  if (isWide(chart)) {
    const below = withRows(view.belowTables?.[drawn]);
    return below ? { ...none, table: below, placement: 'below' } : none;
  }
  const beside = besideSize(drawn) ? withRows(view.besideTables?.[drawn]) : null;
  if (!beside) return none;
  return {
    chart,
    table: beside,
    placement: 'beside',
    columnsSize: drawn === 'F' || beside.fitWidth ? 'M' : 'S',
  };
}
