import {
  rankNearest,
  stationsWithService,
  type NearestCandidate,
  type NearestPlace,
} from '@/engine/starMap/nearest';
import type { StarMapModel } from '@/engine/starMap/model';
import { securityBand } from '@/engine/securityStatus';
import type { JumpBasis } from '@/features/route/jumpBasis';
import { localJumpDistances } from '@/features/route/localRoute';
import { loadIncursions } from '@/features/travel/incursionsData';
import { loadTheraConnections } from '@/lib/eveScout';
import { TRADE_HUBS } from '@/market/hubs';
import { loadNpcStations, loadStationServices } from '@/sde/loadMarketSde';
import type { StationServiceKey } from '@/sde/marketTypes';

export const NEAREST_KINDS = ['hub', 'highsec', 'station', 'incursion', 'hole'] as const;
export type NearestKind = (typeof NEAREST_KINDS)[number];

export const STATION_SERVICES: readonly StationServiceKey[] = [
  'clone',
  'repair',
  'fitting',
  'reprocessing',
  'insurance',
];

async function candidatesFor(
  kind: NearestKind,
  service: StationServiceKey,
  model: StarMapModel
): Promise<NearestCandidate[]> {
  const at = (systemId: number, extra?: Omit<NearestCandidate, 'systemId' | 'name'>) => {
    const system = model.byId.get(systemId);
    return system ? [{ systemId, name: system.name, ...extra }] : [];
  };
  switch (kind) {
    case 'hub':
      return TRADE_HUBS.flatMap((hub) => at(hub.systemId));
    case 'highsec':
      return model.systems
        .filter((s) => securityBand(s.security) === 'highsec')
        .map((s) => ({ systemId: s.id, name: s.name }));
    case 'station': {
      const [data, stations] = await Promise.all([loadStationServices(), loadNpcStations()]);
      const names = new Map(stations.map((s) => [s.id, s.name]));
      return stationsWithService(data, service).flatMap((s) =>
        at(s.systemId, { detail: names.get(s.stationId) })
      );
    }
    case 'incursion': {
      const feed = await loadIncursions();
      if (!feed) throw new Error('Incursions could not load');
      return feed.entries.flatMap((e) =>
        e.infested_solar_systems.flatMap((id) => at(id, { group: e.constellation_id }))
      );
    }
    case 'hole': {
      const now = Date.now();
      const holes = await loadTheraConnections(now);
      if (holes.kind !== 'ok') throw new Error('EVE-Scout is unavailable');
      return holes.connections.filter((c) => c.expiresAt > now).flatMap((c) => at(c.exitSystemId));
    }
  }
}

export async function loadNearest(
  kind: NearestKind,
  service: StationServiceKey,
  originId: number,
  basis: Pick<JumpBasis, 'rules' | 'network'>,
  model: StarMapModel
): Promise<NearestPlace[]> {
  const [distances, candidates] = await Promise.all([
    localJumpDistances(originId, basis.rules, basis.network),
    candidatesFor(kind, service, model),
  ]);
  if (distances.kind !== 'known') throw new Error('The jump graph could not load');
  return rankNearest(distances.jumps, candidates);
}
