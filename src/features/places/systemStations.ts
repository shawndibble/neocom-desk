import { stationsWithService } from '@/engine/starMap/nearest';
import { memoizeAsync } from '@/lib/memoizeAsync';
import { loadNpcStations, loadStationServices } from '@/sde/loadMarketSde';
import type { StationServiceKey } from '@/sde/marketTypes';

export const STATION_SERVICES: readonly StationServiceKey[] = [
  'clone',
  'repair',
  'fitting',
  'reprocessing',
  'insurance',
];

export interface SystemStation {
  id: number;
  name: string;
  services: StationServiceKey[];
  ownerCorporationId?: number;
}

export const loadSystemStations = memoizeAsync(() =>
  Promise.all([loadStationServices(), loadNpcStations()]).then(
    ([data, npc]): ReadonlyMap<number, SystemStation[]> => {
      const services = new Map<number, StationServiceKey[]>();
      for (const service of STATION_SERVICES)
        for (const { stationId } of stationsWithService(data, service))
          services.set(stationId, [...(services.get(stationId) ?? []), service]);
      const bySystem = new Map<number, SystemStation[]>();
      for (const s of npc)
        bySystem.set(s.systemId, [
          ...(bySystem.get(s.systemId) ?? []),
          {
            id: s.id,
            name: s.name,
            services: services.get(s.id) ?? [],
            ownerCorporationId: s.ownerCorporationId,
          },
        ]);
      return bySystem;
    }
  )
);
