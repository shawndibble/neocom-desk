import type { DogmaAttribute } from '@/esi/endpoints';
import { postUniverseNames } from '@/esi/endpoints';
import type { EsiResult } from '@/esi/client';
import { moonName, planetName, stargateName } from './celestialNames';
import { english, sdeRecord, type Localised } from './sdeApi';
import { lookupSolarSystem } from './solarSystems';

export interface UniverseType {
  type_id: number;
  name: string;
  description: string;
  group_id: number;
  published: boolean;
  volume?: number;
  packaged_volume?: number;
  dogma_attributes?: DogmaAttribute[];
  dogma_effects?: { effect_id: number; is_default: boolean }[];
}

export interface UniverseGroup {
  group_id: number;
  name: string;
  category_id: number;
  published: boolean;
}

export interface UniverseRegion {
  region_id: number;
  name: string;
}

export interface UniverseStation {
  station_id: number;
  name: string;
  type_id: number;
  system_id: number;
  owner?: number;
}

export interface UniverseMoon {
  moon_id: number;
  name: string;
  system_id: number;
}

export interface UniverseStargate {
  stargate_id: number;
  name: string;
  system_id: number;
  destination: { system_id: number };
  position: { x: number; y: number; z: number };
}

export interface UniverseSystem {
  system_id: number;
  name: string;
  security_status: number;
}

export interface UniversePlanet {
  planet_id: number;
  name: string;
  system_id: number;
  type_id: number;
}

export interface UniverseSchematic {
  schematic_name: string;
  cycle_time: number;
}

interface SdeType {
  name?: Localised;
  description?: Localised;
  groupID: number;
  published?: boolean;
  volume?: number;
  packagedVolume?: number;
}

interface SdeTypeDogma {
  dogmaAttributes?: { attributeID: number; value: number }[];
  dogmaEffects?: { effectID: number; isDefault: boolean }[];
}

interface SdeGroup {
  name?: Localised;
  categoryID: number;
  published?: boolean;
}

interface SdeNamed {
  name?: Localised;
}

interface SdeStation {
  solarSystemID: number;
  typeID: number;
  ownerID?: number;
}

interface SdeMoon {
  solarSystemID: number;
  celestialIndex: number;
  orbitIndex: number;
}

interface SdeStargate {
  solarSystemID: number;
  destination: { solarSystemID: number };
  position: { x: number; y: number; z: number };
}

interface SdeSystem {
  name?: Localised;
  securityStatus?: number;
}

interface SdePlanet {
  solarSystemID: number;
  typeID: number;
  celestialIndex: number;
}

interface SdeSchematic {
  name?: Localised;
  cycleTime: number;
}

function result<T>(data: T | null): EsiResult<T> {
  return { data, etag: null, pages: 1, expires: null, notModified: false };
}

const NOT_FOUND = result<never>(null);

export async function systemName(systemId: number): Promise<string | null> {
  const baked = await lookupSolarSystem(systemId);
  if (baked) return baked.name;
  return english((await sdeRecord<SdeSystem>('mapSolarSystems', systemId))?.name) || null;
}

export async function getUniverseType(typeId: number): Promise<EsiResult<UniverseType>> {
  const [type, dogma] = await Promise.all([
    sdeRecord<SdeType>('types', typeId),
    sdeRecord<SdeTypeDogma>('typeDogma', typeId),
  ]);
  const name = english(type?.name);
  if (!type || !name) return NOT_FOUND;
  return result({
    type_id: typeId,
    name,
    description: english(type.description),
    group_id: type.groupID,
    published: type.published ?? false,
    volume: type.volume,
    packaged_volume: type.packagedVolume ?? type.volume,
    dogma_attributes: (dogma?.dogmaAttributes ?? []).map((a) => ({
      attribute_id: a.attributeID,
      value: a.value,
    })),
    dogma_effects: (dogma?.dogmaEffects ?? []).map((e) => ({
      effect_id: e.effectID,
      is_default: e.isDefault,
    })),
  });
}

export async function getUniverseGroup(groupId: number): Promise<EsiResult<UniverseGroup>> {
  const group = await sdeRecord<SdeGroup>('groups', groupId);
  const name = english(group?.name);
  if (!group || !name) return NOT_FOUND;
  return result({
    group_id: groupId,
    name,
    category_id: group.categoryID,
    published: group.published ?? false,
  });
}

export async function getUniverseRegion(regionId: number): Promise<EsiResult<UniverseRegion>> {
  const name = english((await sdeRecord<SdeNamed>('mapRegions', regionId))?.name);
  return name ? result({ region_id: regionId, name }) : NOT_FOUND;
}

export async function getUniverseStation(stationId: number): Promise<EsiResult<UniverseStation>> {
  const station = await sdeRecord<SdeStation>('npcStations', stationId);
  if (!station) return NOT_FOUND;
  const names = await postUniverseNames([stationId]);
  const name = names.find((entry) => entry.id === stationId)?.name;
  if (!name) return NOT_FOUND;
  return result({
    station_id: stationId,
    name,
    type_id: station.typeID,
    system_id: station.solarSystemID,
    ...(station.ownerID !== undefined && { owner: station.ownerID }),
  });
}

export async function getUniverseMoon(moonId: number): Promise<EsiResult<UniverseMoon>> {
  const moon = await sdeRecord<SdeMoon>('mapMoons', moonId);
  const system = moon && (await systemName(moon.solarSystemID));
  if (!moon || !system) return NOT_FOUND;
  return result({
    moon_id: moonId,
    name: moonName(system, moon.celestialIndex, moon.orbitIndex),
    system_id: moon.solarSystemID,
  });
}

export async function getUniverseStargate(
  stargateId: number
): Promise<EsiResult<UniverseStargate>> {
  const gate = await sdeRecord<SdeStargate>('mapStargates', stargateId);
  const destination = gate && (await systemName(gate.destination.solarSystemID));
  if (!gate || !destination) return NOT_FOUND;
  return result({
    stargate_id: stargateId,
    name: stargateName(destination),
    system_id: gate.solarSystemID,
    destination: { system_id: gate.destination.solarSystemID },
    position: gate.position,
  });
}

export async function getUniverseSystem(systemId: number): Promise<EsiResult<UniverseSystem>> {
  const system = await sdeRecord<SdeSystem>('mapSolarSystems', systemId);
  const name = english(system?.name);
  if (!system || !name) return NOT_FOUND;
  return result({ system_id: systemId, name, security_status: system.securityStatus ?? 0 });
}

export async function getUniversePlanet(planetId: number): Promise<EsiResult<UniversePlanet>> {
  const planet = await sdeRecord<SdePlanet>('mapPlanets', planetId);
  const system = planet && (await systemName(planet.solarSystemID));
  if (!planet || !system) return NOT_FOUND;
  return result({
    planet_id: planetId,
    name: planetName(system, planet.celestialIndex),
    system_id: planet.solarSystemID,
    type_id: planet.typeID,
  });
}

export async function getUniverseSchematic(
  schematicId: number
): Promise<EsiResult<UniverseSchematic>> {
  const schematic = await sdeRecord<SdeSchematic>('planetSchematics', schematicId);
  const name = english(schematic?.name);
  if (!schematic || !name) return NOT_FOUND;
  return result({ schematic_name: name, cycle_time: schematic.cycleTime });
}
