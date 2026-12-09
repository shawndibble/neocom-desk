import { widthTierClass, type WidthTiers } from './columnWidthTier';

export const MAX_ORE_ICONS = 5;

export interface TaxColumnWidths {
  character: string;
  date: string;
  ore: string;
  status: string;
}

const ORE_TIERS: WidthTiers = [
  [1, 'sm:w-14'],
  [2, 'sm:w-16'],
  [3, 'sm:w-20'],
  [4, 'sm:w-24'],
];

export function oreColumnWidthClass(iconCounts: readonly number[]): string {
  return widthTierClass(Math.max(0, ...iconCounts), ORE_TIERS, 'sm:w-28');
}

export function dateColumnWidthClass(hasRange: boolean): string {
  return hasRange ? 'sm:w-36' : 'sm:w-28';
}
