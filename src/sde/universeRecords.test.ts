import { beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { ESI_BASE_URL } from '@/esi/client';
import { mswServer, sdeRecords } from '@/test/msw';

vi.mock('./solarSystems', () => ({ lookupSolarSystem: vi.fn(async () => undefined) }));

import {
  getUniverseGroup,
  getUniverseMoon,
  getUniversePlanet,
  getUniverseRegion,
  getUniverseSchematic,
  getUniverseStargate,
  getUniverseStation,
  getUniverseSystem,
  getUniverseType,
} from './universeRecords';

const named = (en: string) => ({ en, de: `${en} (de)` });

const RECORDS = {
  'types/587': {
    typeID: 587,
    name: named('Rifter'),
    description: named('The Rifter is a very powerful combat frigate.'),
    groupID: 25,
    published: true,
    volume: 27289,
    packagedVolume: 2500,
  },
  'typeDogma/587': {
    typeID: 587,
    dogmaAttributes: [{ attributeID: 9, value: 350 }],
    dogmaEffects: [{ effectID: 5779, isDefault: false }],
  },
  'types/2': { typeID: 2, name: {}, groupID: 1 },
  'groups/25': { groupID: 25, name: named('Frigate'), categoryID: 6, published: true },
  'mapRegions/10000002': { regionID: 10000002, name: named('The Forge') },
  'npcStations/60003760': { solarSystemID: 30000142, typeID: 52678, ownerID: 1000035 },
  'mapSolarSystems/30000142': { name: named('Jita'), securityStatus: 0.945913 },
  'mapSolarSystems/30000140': { name: named('Maurasi'), securityStatus: 0.9 },
  'mapSolarSystems/30000117': { name: named('Khabi'), securityStatus: 0.6 },
  'mapMoons/40009087': { solarSystemID: 30000142, celestialIndex: 4, orbitIndex: 4 },
  'mapPlanets/40007709': { solarSystemID: 30000117, typeID: 13, celestialIndex: 14 },
  'mapStargates/50001248': {
    solarSystemID: 30000142,
    destination: { solarSystemID: 30000140, stargateID: 50000802 },
    position: { x: -4067658424320, y: -710585180160, z: -3956625039360 },
  },
  'planetSchematics/66': { schematicID: 66, name: named('Coolant'), cycleTime: 3600 },
};

const server = mswServer();
let namesRequests = 0;

beforeEach(() => {
  namesRequests = 0;
  server.use(
    http.post(`${ESI_BASE_URL}/universe/names`, () => {
      namesRequests++;
      return HttpResponse.json([
        {
          id: 60003760,
          name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
          category: 'station',
        },
      ]);
    }),
    ...sdeRecords(RECORDS)
  );
});

describe('static universe records from the SDE API, in the shape ESI served them', () => {
  it('reads a type with its dogma', async () => {
    expect((await getUniverseType(587)).data).toEqual({
      type_id: 587,
      name: 'Rifter',
      description: 'The Rifter is a very powerful combat frigate.',
      group_id: 25,
      published: true,
      volume: 27289,
      packaged_volume: 2500,
      dogma_attributes: [{ attribute_id: 9, value: 350 }],
      dogma_effects: [{ effect_id: 5779, is_default: false }],
    });
  });

  it('answers no data for an unknown record or one without an English name', async () => {
    expect((await getUniverseType(1)).data).toBeNull();
    expect((await getUniverseType(2)).data).toBeNull();
    expect((await getUniverseGroup(1)).data).toBeNull();
  });

  it('reads a group, region, system and schematic', async () => {
    expect((await getUniverseGroup(25)).data).toEqual({
      group_id: 25,
      name: 'Frigate',
      category_id: 6,
      published: true,
    });
    expect((await getUniverseRegion(10000002)).data).toEqual({
      region_id: 10000002,
      name: 'The Forge',
    });
    expect((await getUniverseSystem(30000142)).data).toEqual({
      system_id: 30000142,
      name: 'Jita',
      security_status: 0.945913,
    });
    expect((await getUniverseSchematic(66)).data).toEqual({
      schematic_name: 'Coolant',
      cycle_time: 3600,
    });
  });

  it('builds planet, moon and stargate names the way ESI wrote them', async () => {
    expect((await getUniversePlanet(40007709)).data).toEqual({
      planet_id: 40007709,
      name: 'Khabi XIV',
      system_id: 30000117,
      type_id: 13,
    });
    expect((await getUniverseMoon(40009087)).data).toEqual({
      moon_id: 40009087,
      name: 'Jita IV - Moon 4',
      system_id: 30000142,
    });
    expect((await getUniverseStargate(50001248)).data).toEqual({
      stargate_id: 50001248,
      name: 'Stargate (Maurasi)',
      system_id: 30000142,
      destination: { system_id: 30000140 },
      position: { x: -4067658424320, y: -710585180160, z: -3956625039360 },
    });
  });

  it('names a station from ESI only once the SDE has its record', async () => {
    expect((await getUniverseStation(60003760)).data).toEqual({
      station_id: 60003760,
      name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
      type_id: 52678,
      system_id: 30000142,
      owner: 1000035,
    });
    expect((await getUniverseStation(60000001)).data).toBeNull();
    expect(namesRequests).toBe(1);
  });
});
