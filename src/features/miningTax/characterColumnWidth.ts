import { widthTierClass, type WidthTiers } from './columnWidthTier';

const TIERS: WidthTiers = [
  [12, 'sm:w-28'],
  [14, 'sm:w-32'],
  [16, 'sm:w-36'],
  [18, 'sm:w-40'],
  [21, 'sm:w-44'],
];

export function characterColumnWidthClass(names: readonly string[]): string {
  return widthTierClass(Math.max(0, ...names.map((name) => name.length)), TIERS, 'sm:w-48');
}
