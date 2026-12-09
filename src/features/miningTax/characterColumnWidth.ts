const TIERS: readonly (readonly [number, string])[] = [
  [12, 'sm:w-28'],
  [14, 'sm:w-32'],
  [16, 'sm:w-36'],
  [18, 'sm:w-40'],
  [21, 'sm:w-44'],
];
const WIDEST = 'sm:w-48';

export function characterColumnWidthClass(names: readonly string[]): string {
  const longest = Math.max(0, ...names.map((name) => name.length));
  return TIERS.find(([max]) => longest <= max)?.[1] ?? WIDEST;
}
