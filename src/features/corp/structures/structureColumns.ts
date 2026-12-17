import { createColumnVisibilitySetting } from '@/lib/columnVisibility';

export const STRUCTURE_COLUMN_IDS = [
  'corp',
  'type',
  'system',
  'fuel',
  'blocks',
  'needed',
  'inHangar',
  'state',
  'timer',
  'services',
  'unanchoring',
] as const;

export type StructureColumnId = (typeof STRUCTURE_COLUMN_IDS)[number];

export const useVisibleStructureColumns = createColumnVisibilitySetting({
  key: 'corpStructuresVisibleColumns',
  ids: STRUCTURE_COLUMN_IDS,
  allowEmpty: true,
});
