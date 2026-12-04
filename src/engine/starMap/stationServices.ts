export const STATIONS_FOLD_AFTER = 5;

interface WithServices<S> {
  services: readonly S[];
}

export interface ServiceCount<S> {
  service: S;
  count: number;
}

export function serviceCounts<S>(
  stations: readonly WithServices<S>[],
  order: readonly S[]
): ServiceCount<S>[] {
  return order
    .map((service) => ({
      service,
      count: stations.filter((s) => s.services.includes(service)).length,
    }))
    .filter((c) => c.count > 0);
}

export function stationsOffering<T extends WithServices<unknown>>(
  stations: readonly T[],
  service: T['services'][number] | null
): readonly T[] {
  return service === null ? stations : stations.filter((s) => s.services.includes(service));
}

export function stationsFoldedAtFirst(count: number): boolean {
  return count > STATIONS_FOLD_AFTER;
}
