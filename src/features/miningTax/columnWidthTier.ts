export type WidthTiers = readonly (readonly [maxChars: number, widthClass: string])[];

export function widthTierClass(longest: number, tiers: WidthTiers, widest: string): string {
  return tiers.find(([max]) => longest <= max)?.[1] ?? widest;
}
