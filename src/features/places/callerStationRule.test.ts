import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { mswServer, sdeRecords } from '@/test/msw';
import { configureEsi, ESI_BASE_URL } from '@/esi/client';
import { resetRevalidationState } from '@/esi/cache';
import { db } from '@/db';
import { seedCharacter } from '@/test/seed';
import { clearNpcStationIndex } from '@/sde/npcStations';
import { clearSolarSystemIndex } from '@/sde/solarSystems';
import type { NpcStationEntry, SolarSystemEntry } from '@/sde/marketTypes';
import { loadBlueprintLocation } from '@/features/bpcContracts/blueprintLocation';
import {
  loadContractLocationName,
  loadContractSystemName,
} from '@/features/character/contractLocationName';

const ASKING = 91;
const ALT = 92;
const WORMHOLE_SYSTEM = 31000007;
const NULLSEC_SYSTEM = 30045349;

const STATIONS: NpcStationEntry[] = [
  { id: 60003760, name: 'Jita IV - Moon 4', systemId: 30000142, typeId: 52678 },
  { id: 60_000_000, name: 'First In The Block', systemId: 30000142, typeId: 52678 },
  { id: 69_999_999, name: 'Last In The Block', systemId: 30000142, typeId: 52678 },
  { id: 70_000_000, name: 'Past The Block', systemId: 30000142, typeId: 52678 },
];
const SYSTEMS: SolarSystemEntry[] = [
  { id: 30000142, name: 'Jita', security: 0.9459, regionId: 10000002 },
  { id: WORMHOLE_SYSTEM, name: 'J105443', security: -0.99, regionId: 11000001 },
  { id: NULLSEC_SYSTEM, name: '1DQ1-A', security: -0.31, regionId: 10000060 },
];
const STRUCTURES: Record<number, { name: string; solar_system_id: number; seenBy?: number }> = {
  60_099_998: { name: 'Predates The Snapshot', solar_system_id: 30000142 },
  1_000_000_000_000: { name: 'Floor Citadel', solar_system_id: NULLSEC_SYSTEM },
  1_000_000_000_001: { name: 'Tycho Brahe 18 HQ', solar_system_id: WORMHOLE_SYSTEM },
  1_000_000_000_002: { name: 'Seen By The Alt', solar_system_id: 30000142, seenBy: ALT },
};
const BROKEN_STRUCTURE = 1_000_000_000_003;
const FORBIDDEN = new Set([60_099_999, 999, 1_000_000_000_002]);
const ESI_STATIONS: Record<number, string | null> = {
  60003760: 'Jita IV - Moon 4',
  60_099_999: 'Somewhere New',
  60_099_997: null,
};

const loadNpcStations = vi.fn(async (): Promise<NpcStationEntry[]> => STATIONS);
const loadSolarSystems = vi.fn(async (): Promise<SolarSystemEntry[]> => SYSTEMS);
vi.mock('@/sde/loadMarketSde', () => ({
  loadNpcStations: () => loadNpcStations(),
  loadSolarSystems: () => loadSolarSystems(),
}));

const requests: string[] = [];
const server = mswServer();

beforeAll(() => {
  server.events.on('request:start', ({ request }) => {
    if (!request.url.startsWith(ESI_BASE_URL)) return;
    const as = request.headers.get('authorization')?.replace('Bearer tok-', ' as ') ?? '';
    requests.push(`${request.method} ${new URL(request.url).pathname}${as}`);
  });
});

beforeEach(async () => {
  configureEsi({ getToken: vi.fn(async (characterId: number) => `tok-${characterId}`) });
  await db.characters.clear();
  await seedCharacter(ASKING);
  await seedCharacter(ALT);
  server.use(
    ...sdeRecords({
      'npcStations/60003760': { solarSystemID: 30000142, typeID: 52678 },
      'npcStations/60099999': { solarSystemID: 30000142, typeID: 1531 },
      'npcStations/60099997': { solarSystemID: 30000142, typeID: 1531 },
      'npcStations/60099996': { solarSystemID: 30000142, typeID: 1531 },
    }),
    http.post(`${ESI_BASE_URL}/universe/names`, async ({ request }) => {
      const ids = (await request.json()) as number[];
      if (ids.includes(60_099_996)) return HttpResponse.json({ error: 'Down' }, { status: 500 });
      return HttpResponse.json(
        ids.flatMap((id) => {
          const name = ESI_STATIONS[id];
          return name ? [{ id, name, category: 'station' }] : [];
        })
      );
    }),
    http.get(`${ESI_BASE_URL}/universe/structures/:id`, ({ params, request }) => {
      const id = Number(params.id);
      const asCharacter = Number(request.headers.get('authorization')?.replace('Bearer tok-', ''));
      const structure = STRUCTURES[id];
      if (id === BROKEN_STRUCTURE) return HttpResponse.json({ error: 'Down' }, { status: 500 });
      if (FORBIDDEN.has(id) && structure?.seenBy !== asCharacter) {
        return HttpResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      if (!structure) return HttpResponse.json({ error: 'Not found' }, { status: 404 });
      return HttpResponse.json({
        name: structure.name,
        owner_id: 1,
        solar_system_id: structure.solar_system_id,
      });
    })
  );
});

afterEach(() => {
  configureEsi({ getToken: null });
});

async function fresh<T>(read: () => Promise<T>): Promise<{ out: T; requests: string[] }> {
  await db.esiCache.clear();
  resetRevalidationState();
  clearNpcStationIndex();
  clearSolarSystemIndex();
  requests.length = 0;
  const out = await read();
  return { out, requests: [...new Set(requests)].sort() };
}

const NOTHING = { name: null, regionId: null, space: null, systemId: null };
const JITA_BLUEPRINT = { regionId: 10000002, space: 'highsec', systemId: 30000142 };

interface Row {
  label: string;
  id: number;
  name: string | null;
  system: string | null;
  blueprint: {
    name: string | null;
    regionId: number | null;
    space: string | null;
    systemId: number | null;
  };
  requests: string[];
}

const unlisted = (label: string, id: number): Row => ({
  label,
  id,
  name: null,
  system: null,
  blueprint: NOTHING,
  requests: [`GET /universe/structures/${id} as ${ASKING}`],
});

const SNAPSHOT_READABLE: Row[] = [
  {
    label: 'an NPC station the snapshot lists',
    id: 60003760,
    name: 'Jita IV - Moon 4',
    system: 'Jita',
    blueprint: { name: 'Jita IV - Moon 4', ...JITA_BLUEPRINT },
    requests: [],
  },
  {
    label: 'the first id of the NPC block, listed',
    id: 60_000_000,
    name: 'First In The Block',
    system: 'Jita',
    blueprint: { name: 'First In The Block', ...JITA_BLUEPRINT },
    requests: [],
  },
  {
    label: 'the last id of the NPC block, listed',
    id: 69_999_999,
    name: 'Last In The Block',
    system: 'Jita',
    blueprint: { name: 'Last In The Block', ...JITA_BLUEPRINT },
    requests: [],
  },
  {
    label: 'the first id past the NPC block, still listed by the snapshot',
    id: 70_000_000,
    name: 'Past The Block',
    system: 'Jita',
    blueprint: { name: 'Past The Block', ...JITA_BLUEPRINT },
    requests: [],
  },
  {
    label: 'the id just under the NPC block, not listed: a structure lookup that finds nothing',
    id: 59_999_999,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/59999999 as ${ASKING}`],
  },
  {
    label: 'an id in the NPC block the snapshot predates: a structure lookup that is refused',
    id: 60_099_999,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [
      `GET /universe/structures/60099999 as ${ASKING}`,
      `GET /universe/structures/60099999 as ${ALT}`,
    ],
  },
  {
    label: 'an id in the NPC block the snapshot predates, served by the structure endpoint',
    id: 60_099_998,
    name: 'Predates The Snapshot',
    system: 'Jita',
    blueprint: { name: 'Predates The Snapshot', ...JITA_BLUEPRINT },
    requests: [`GET /universe/structures/60099998 as ${ASKING}`],
  },
  {
    label: 'the id just under the stock-target cut-off, not listed',
    id: 99_999_999,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/99999999 as ${ASKING}`],
  },
  {
    label: 'the stock-target cut-off id, not listed',
    id: 100_000_000,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/100000000 as ${ASKING}`],
  },
  {
    label: 'the id just under the Upwell floor, not listed',
    id: 999_999_999_999,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/999999999999 as ${ASKING}`],
  },
  {
    label: 'the Upwell floor id, a structure in nullsec',
    id: 1_000_000_000_000,
    name: 'Floor Citadel',
    system: '1DQ1-A',
    blueprint: {
      name: 'Floor Citadel',
      regionId: 10000060,
      space: 'nullsec',
      systemId: NULLSEC_SYSTEM,
    },
    requests: [`GET /universe/structures/1000000000000 as ${ASKING}`],
  },
  {
    label: 'a player structure in a wormhole',
    id: 1_000_000_000_001,
    name: 'Tycho Brahe 18 HQ',
    system: 'J105443',
    blueprint: {
      name: 'Tycho Brahe 18 HQ',
      regionId: 11000001,
      space: 'wormhole',
      systemId: WORMHOLE_SYSTEM,
    },
    requests: [`GET /universe/structures/1000000000001 as ${ASKING}`],
  },
  {
    label: 'a structure the asking Character is refused but another stored Character can see',
    id: 1_000_000_000_002,
    name: 'Seen By The Alt',
    system: 'Jita',
    blueprint: { name: 'Seen By The Alt', regionId: null, space: null, systemId: null },
    requests: [
      `GET /universe/structures/1000000000002 as ${ASKING}`,
      `GET /universe/structures/1000000000002 as ${ALT}`,
    ],
  },
  {
    label: 'a solar system id',
    id: 30000142,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/30000142 as ${ASKING}`],
  },
  {
    label: 'an id that is nothing',
    id: 12345,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/12345 as ${ASKING}`],
  },
  {
    label: 'a structure outside the Character ACL',
    id: 999,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [
      `GET /universe/structures/999 as ${ASKING}`,
      `GET /universe/structures/999 as ${ALT}`,
    ],
  },
  {
    label: 'a structure whose lookup fails outright',
    id: BROKEN_STRUCTURE,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/1000000000003 as ${ASKING}`],
  },
  unlisted('the id just under the solar system block', 29_999_999),
  unlisted('the first id of the solar system block', 30_000_000),
  unlisted('the last id of the solar system block', 32_999_999),
  unlisted('the first id past the solar system block', 33_000_000),
];

const SNAPSHOT_UNREADABLE: Row[] = [
  {
    label: 'an NPC station, named by the station record',
    id: 60003760,
    name: 'Jita IV - Moon 4',
    system: 'Jita',
    blueprint: { name: 'Jita IV - Moon 4', ...JITA_BLUEPRINT },
    requests: ['POST /universe/names'],
  },
  {
    label: 'a station the snapshot would have predated, named by the station record',
    id: 60_099_999,
    name: 'Somewhere New',
    system: 'Jita',
    blueprint: { name: 'Somewhere New', ...JITA_BLUEPRINT },
    requests: ['POST /universe/names'],
  },
  {
    label: 'a station record with no name behind it falls through to the structure lookup',
    id: 60_099_997,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/60099997 as ${ASKING}`, 'POST /universe/names'],
  },
  {
    label: 'a player structure, after the station probe finds nothing',
    id: 1_000_000_000_001,
    name: 'Tycho Brahe 18 HQ',
    system: 'J105443',
    blueprint: {
      name: 'Tycho Brahe 18 HQ',
      regionId: 11000001,
      space: 'wormhole',
      systemId: WORMHOLE_SYSTEM,
    },
    requests: [`GET /universe/structures/1000000000001 as ${ASKING}`],
  },
  {
    label: 'a solar system id',
    id: 30000142,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/30000142 as ${ASKING}`],
  },
  {
    label: 'the id just under the NPC block',
    id: 59_999_999,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/59999999 as ${ASKING}`],
  },
  {
    label: 'a structure the asking Character is refused but another stored Character can see',
    id: 1_000_000_000_002,
    name: 'Seen By The Alt',
    system: 'Jita',
    blueprint: { name: 'Seen By The Alt', regionId: null, space: null, systemId: null },
    requests: [
      `GET /universe/structures/1000000000002 as ${ASKING}`,
      `GET /universe/structures/1000000000002 as ${ALT}`,
    ],
  },
  {
    label:
      'a station record whose name lookup fails outright falls through to the structure lookup',
    id: 60_099_996,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/60099996 as ${ASKING}`, 'POST /universe/names'],
  },
  {
    label: 'a structure whose lookup fails outright',
    id: BROKEN_STRUCTURE,
    name: null,
    system: null,
    blueprint: NOTHING,
    requests: [`GET /universe/structures/1000000000003 as ${ASKING}`],
  },
  unlisted('the first id past the NPC block', 70_000_000),
  unlisted('the id just under the stock-target cut-off', 99_999_999),
  unlisted('the stock-target cut-off id', 100_000_000),
  unlisted('the id just under the Upwell floor', 999_999_999_999),
  {
    label: 'the Upwell floor id, a structure in nullsec',
    id: 1_000_000_000_000,
    name: 'Floor Citadel',
    system: '1DQ1-A',
    blueprint: {
      name: 'Floor Citadel',
      regionId: 10000060,
      space: 'nullsec',
      systemId: NULLSEC_SYSTEM,
    },
    requests: [`GET /universe/structures/1000000000000 as ${ASKING}`],
  },
];

const readers = (id: number) => ({
  name: () => loadContractLocationName(ASKING, id),
  system: () => loadContractSystemName(ASKING, id),
  blueprint: () => loadBlueprintLocation(ASKING, id),
});

describe('the station-versus-structure rule of the contract and blueprint location readers', () => {
  describe('with the NPC station snapshot readable', () => {
    it.each(SNAPSHOT_READABLE)('$label ($id)', async (row) => {
      const read = readers(row.id);
      const name = await fresh(read.name);
      const system = await fresh(read.system);
      const blueprint = await fresh(read.blueprint);
      expect({
        name: name.out,
        system: system.out,
        blueprint: blueprint.out,
      }).toEqual({ name: row.name, system: row.system, blueprint: row.blueprint });
      expect({
        name: name.requests,
        system: system.requests,
        blueprint: blueprint.requests,
      }).toEqual({
        name: row.requests,
        system: row.requests,
        blueprint: row.requests,
      });
    });
  });

  describe('what a reader keeps and who it asks as', () => {
    it('keeps each result in the ESI cache under its own key and shape', async () => {
      await fresh(() => loadContractLocationName(ASKING, 60003760));
      expect((await db.esiCache.get([ASKING, 'contract-location:60003760']))?.value).toBe(
        'Jita IV - Moon 4'
      );
      await fresh(() => loadBlueprintLocation(ASKING, 60003760));
      expect(
        (await db.esiCache.get([ASKING, 'bpc-blueprint-location:v2:60003760']))?.value
      ).toEqual({ name: 'Jita IV - Moon 4', ...JITA_BLUEPRINT });
    });

    it('a reader of one field asks the structure endpoint once, even when it finds nothing', async () => {
      const structureReads = async (read: () => Promise<unknown>) => {
        await db.esiCache.clear();
        resetRevalidationState();
        clearNpcStationIndex();
        clearSolarSystemIndex();
        requests.length = 0;
        await read();
        return requests.filter((request) => request.includes('/universe/structures/')).length;
      };
      const read = readers(59_999_999);
      expect(await structureReads(read.name)).toBe(1);
      expect(await structureReads(read.system)).toBe(1);
    });

    it('asks as Character 0 when a contract carries no Character', async () => {
      const read = await fresh(() => loadContractSystemName(0, 0));
      expect(read).toEqual({ out: null, requests: ['GET /universe/structures/0 as 0'] });
    });
  });

  describe('with the NPC station snapshot unreadable', () => {
    beforeEach(() => {
      loadNpcStations.mockRejectedValue(new Error('offline'));
    });
    afterEach(() => {
      loadNpcStations.mockReset();
      loadNpcStations.mockResolvedValue(STATIONS);
    });

    it.each(SNAPSHOT_UNREADABLE)('$label ($id)', async (row) => {
      const read = readers(row.id);
      const name = await fresh(read.name);
      const system = await fresh(read.system);
      const blueprint = await fresh(read.blueprint);
      expect({
        name: name.out,
        system: system.out,
        blueprint: blueprint.out,
      }).toEqual({ name: row.name, system: row.system, blueprint: row.blueprint });
      expect({
        name: name.requests,
        system: system.requests,
        blueprint: blueprint.requests,
      }).toEqual({
        name: row.requests,
        system: row.requests,
        blueprint: row.requests,
      });
    });
  });
});
