import { createColumnVisibilitySetting } from '@/lib/columnVisibility';

export const STOCK_COLUMN_IDS = [
  'target',
  'listed',
  'inHangar',
  'inJobs',
  'fill',
  'fromHangar',
  'toSource',
  'cost',
  'status',
] as const;

export const STOCK_DEFAULT_COLUMNS: readonly StockColumnId[] = [
  'target',
  'listed',
  'fromHangar',
  'toSource',
  'status',
];

export type StockColumnId = (typeof STOCK_COLUMN_IDS)[number];

export const useVisibleStockColumns = createColumnVisibilitySetting({
  key: 'stockColumns',
  ids: STOCK_COLUMN_IDS,
  defaultVisible: STOCK_DEFAULT_COLUMNS,
});
