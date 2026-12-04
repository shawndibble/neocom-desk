import { createColumnVisibilitySetting } from '@/lib/columnVisibility';

export const CONTRACTS_HISTORY_COLUMN_IDS = [
  'type',
  'status',
  'issuer',
  'receiver',
  'price',
  'collateral',
  'issued',
  'expires',
] as const;
export const CONTRACTS_HISTORY_DEFAULT_COLUMN_IDS = CONTRACTS_HISTORY_COLUMN_IDS.filter(
  (id) => id !== 'collateral'
);
export type ContractsHistoryColumnId = (typeof CONTRACTS_HISTORY_COLUMN_IDS)[number];

export const contractsHistoryColumnsStore = createColumnVisibilitySetting({
  key: 'contractsHistoryVisibleColumns.v4',
  ids: CONTRACTS_HISTORY_COLUMN_IDS,
  defaultVisible: CONTRACTS_HISTORY_DEFAULT_COLUMN_IDS,
});
