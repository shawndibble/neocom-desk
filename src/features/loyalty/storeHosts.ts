import hosts from './lpStoreHosts.json';

const HOSTS: ReadonlyMap<number, readonly number[]> = new Map(
  Object.entries(hosts as Record<string, number[]>).map(([store, ids]) => [Number(store), ids])
);

export function storeHostIds(corporationId: number): readonly number[] {
  return HOSTS.get(corporationId) ?? [];
}

export function storeOwnerIds(corporationId: number): ReadonlySet<number> {
  return new Set([corporationId, ...storeHostIds(corporationId)]);
}
