export function latestUpdated<T extends { updatedAt: number }>(items: readonly T[]): T | null {
  if (items.length === 0) return null;
  return items.reduce((latest, p) => (p.updatedAt > latest.updatedAt ? p : latest));
}
