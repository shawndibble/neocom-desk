import { lookupNpcStation } from '@/sde/npcStations';
import { loadStationName, loadStationSystemId } from '@/features/character/stations';
import { loadStructureName, loadStructureSystemId } from '@/features/character/structures';
import { loadSystemName, loadSystemSecurity } from '@/features/character/systemSecurity';
import { placeKindOf } from './classify';
import type { PlaceRef, PlaceSource } from './types';

export const productionPlaceSource: PlaceSource = {
  snapshotStation: (id) => lookupNpcStation(id),
  stationName: (id) => loadStationName(id),
  stationSystemId: (id) => loadStationSystemId(id),
  structureName: (characterId, id) => loadStructureName(characterId, id),
  structureSystemId: (characterId, id) => loadStructureSystemId(characterId, id),
  systemName: (id) => loadSystemName(id),
  systemSecurity: (id) => loadSystemSecurity(id),
};

export interface ResolvedPlace {
  name: string | null;
  systemId: number | null;
}

interface ResolveOptions {
  name?: boolean;
  systemId?: boolean;
  settle?: boolean;
  stationRule?: 'idBlock' | 'snapshot';
}

const nowhere = (): ResolvedPlace => ({ name: null, systemId: null });

export async function resolvePlace(
  ref: PlaceRef,
  source: PlaceSource = productionPlaceSource,
  opts: ResolveOptions = {}
): Promise<ResolvedPlace> {
  const wantName = opts.name !== false;
  const wantSystem = opts.systemId !== false;
  const read = <T>(p: Promise<T | null> | null): Promise<T | null> =>
    p === null ? Promise.resolve(null) : opts.settle ? p.catch(() => null) : p;
  const { locationId } = ref;
  const characterId = ref.characterId ?? null;

  const station = async (): Promise<ResolvedPlace> => {
    const [name, systemId] = await Promise.all([
      read(wantName ? source.stationName(locationId) : null),
      read(wantSystem ? source.stationSystemId(locationId) : null),
    ]);
    return { name, systemId };
  };
  const structure = async (): Promise<ResolvedPlace> => {
    if (characterId === null) return nowhere();
    const [name, systemId] = await Promise.all([
      read(wantName ? source.structureName(characterId, locationId) : null),
      read(wantSystem ? source.structureSystemId(characterId, locationId) : null),
    ]);
    return { name, systemId };
  };

  const bySnapshot = async (): Promise<ResolvedPlace> => {
    const snapshot = await source.snapshotStation(locationId);
    if (snapshot) {
      return {
        name: wantName ? snapshot.name : null,
        systemId: wantSystem ? snapshot.systemId : null,
      };
    }
    if (snapshot === null) return structure();
    if (wantName) {
      const name = await read(source.stationName(locationId));
      if (name) {
        const systemId = await read(wantSystem ? source.stationSystemId(locationId) : null);
        return { name, systemId };
      }
    } else {
      const systemId = await read(wantSystem ? source.stationSystemId(locationId) : null);
      if (systemId !== null) return { name: null, systemId };
    }
    return structure();
  };

  if (opts.stationRule === 'snapshot') return bySnapshot();

  switch (placeKindOf(ref)) {
    case 'solar_system':
      return {
        name: await read(wantName ? source.systemName(locationId) : null),
        systemId: wantSystem ? locationId : null,
      };
    case 'station':
      return station();
    case 'structure':
      return structure();
    default:
      return nowhere();
  }
}
