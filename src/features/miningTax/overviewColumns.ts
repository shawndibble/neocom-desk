import { createColumnVisibilitySetting } from '@/lib/columnVisibility';

export const OVERVIEW_COLUMN_IDS = [
  'character',
  'system',
  'oreBreakdown',
  'units',
  'volume',
  'rawValue',
  'buyValue',
  'sellValue',
  'refineValue',
  'refineDelta',
] as const;

export type OverviewColumnId = (typeof OVERVIEW_COLUMN_IDS)[number];

const REFINED_COLUMNS: readonly OverviewColumnId[] = ['refineValue', 'refineDelta'];

export const DEFAULT_VISIBLE_OVERVIEW_COLUMNS: readonly OverviewColumnId[] = [
  'character',
  'system',
  'oreBreakdown',
  'volume',
  'rawValue',
  'refineValue',
  'refineDelta',
];

export const VISIBLE_OVERVIEW_COLUMNS_KEY = 'miningYieldOverviewVisibleColumns';

export const useVisibleOverviewColumns = createColumnVisibilitySetting({
  key: VISIBLE_OVERVIEW_COLUMNS_KEY,
  ids: OVERVIEW_COLUMN_IDS,
  defaultVisible: DEFAULT_VISIBLE_OVERVIEW_COLUMNS,
  retired: ['total'],
});

export function withRefineDelta(stored: readonly OverviewColumnId[]): readonly OverviewColumnId[] {
  return stored.includes('refineValue') && !stored.includes('refineDelta')
    ? [...stored, 'refineDelta']
    : stored;
}

export function availableOverviewColumns(
  showRefining: boolean,
  showCharacterColumn: boolean
): readonly OverviewColumnId[] {
  return OVERVIEW_COLUMN_IDS.filter((id) => {
    if (REFINED_COLUMNS.includes(id) && !showRefining) return false;
    if (id === 'character' && !showCharacterColumn) return false;
    return true;
  });
}

export function visibleAvailableColumns(
  visible: readonly OverviewColumnId[],
  showRefining: boolean,
  showCharacterColumn: boolean
): readonly OverviewColumnId[] {
  const available = new Set(availableOverviewColumns(showRefining, showCharacterColumn));
  return visible.filter((id) => available.has(id));
}
