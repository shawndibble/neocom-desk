export function shrinkBatches<K>(
  batchesOf: Map<K, number>,
  order: readonly K[],
  stillCovers: (trial: ReadonlyMap<K, number>) => boolean
): void {
  for (const key of order) {
    let lo = 0;
    let hi = batchesOf.get(key) ?? 0;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (stillCovers(new Map(batchesOf).set(key, mid))) hi = mid;
      else lo = mid + 1;
    }
    batchesOf.set(key, lo);
  }
}
