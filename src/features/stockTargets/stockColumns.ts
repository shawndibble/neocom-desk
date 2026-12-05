import { createColumnVisibilitySetting } from '@/lib/columnVisibility';

export const STOCK_COLUMN_IDS = [
  'target',
  'listed',
  'inHangar',
  'inJobs',
  'fill',
  'restock',
  'cost',
  'status',
] as const;

export const STOCK_DEFAULT_COLUMNS: readonly StockColumnId[] = [
  'target',
  'listed',
  'inHangar',
  'restock',
  'status',
];

export type StockColumnId = (typeof STOCK_COLUMN_IDS)[number];

export const useVisibleStockColumns = createColumnVisibilitySetting({
  key: 'stockVisibleColumns',
  ids: STOCK_COLUMN_IDS,
  defaultVisible: STOCK_DEFAULT_COLUMNS,
});
