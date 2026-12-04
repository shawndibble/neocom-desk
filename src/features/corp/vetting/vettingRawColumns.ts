import { createColumnVisibilitySetting } from '@/lib/columnVisibility';
import type { VettingRawSource } from '@/engine/vetting';

export const RAW_COLUMN_IDS = [
  'kind',
  'party',
  'amount',
  'standing',
  'recipients',
  'status',
  'group',
  'level',
  'ship',
  'system',
  'joined',
  'left',
  'tenure',
  'character',
  'flag',
] as const;

export type RawColumnId = (typeof RAW_COLUMN_IDS)[number];

const SOURCES: readonly VettingRawSource[] = [
  'wallet',
  'contact',
  'mail',
  'contract',
  'skills',
  'history',
  'kills',
];

export const useRawColumnSettings = Object.fromEntries(
  SOURCES.map((source) => [
    source,
    createColumnVisibilitySetting({
      key: `vettingRawColumns.${source}`,
      ids: RAW_COLUMN_IDS,
      allowEmpty: true,
      dropUnknown: true,
    }),
  ])
) as Record<VettingRawSource, ReturnType<typeof createColumnVisibilitySetting<RawColumnId>>>;
