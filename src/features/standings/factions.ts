import { loadNpcCorporationsFile } from '@/sde/loadSde';
import type { NpcFactionEntry } from '@/sde/types';

export interface UniverseFaction {
  faction_id: number;
  name: string;
  description: string;
  corporation_id?: number;
  militia_corporation_id?: number;
  size_factor: number;
  solar_system_id?: number;
  station_count: number;
  station_system_count: number;
  is_unique: boolean;
}

function toFaction(entry: NpcFactionEntry): UniverseFaction {
  return {
    faction_id: entry.id,
    name: entry.name,
    description: entry.description,
    ...(entry.corporationId !== undefined && { corporation_id: entry.corporationId }),
    ...(entry.militiaCorporationId !== undefined && {
      militia_corporation_id: entry.militiaCorporationId,
    }),
    size_factor: entry.sizeFactor,
    ...(entry.solarSystemId !== undefined && { solar_system_id: entry.solarSystemId }),
    station_count: entry.stationCount,
    station_system_count: entry.stationSystemCount,
    is_unique: entry.isUnique,
  };
}

export async function loadFactions(): Promise<UniverseFaction[] | null> {
  const file = await loadNpcCorporationsFile().catch(() => null);
  return file ? file.factions.map(toFaction) : null;
}
