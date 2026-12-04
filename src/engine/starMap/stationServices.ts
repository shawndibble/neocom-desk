interface WithServices<S> {
  services: readonly S[];
}

export function serviceCounts<S>(
  stations: readonly WithServices<S>[],
  order: readonly S[]
): ReadonlyMap<S, number> {
  const counts = new Map<S, number>();
  for (const service of order) {
    const count = stations.filter((s) => s.services.includes(service)).length;
    if (count > 0) counts.set(service, count);
  }
  return counts;
}

export function stationsOffering<T extends WithServices<unknown>>(
  stations: readonly T[],
  service: T['services'][number] | null
): readonly T[] {
  return service === null ? stations : stations.filter((s) => s.services.includes(service));
}
