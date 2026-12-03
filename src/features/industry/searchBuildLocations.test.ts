import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ESI_BASE_URL, configureEsi } from '@/esi/client';
import { SDE_TEST_RELEASE, sdeRecords } from '@/test/msw';
import { SDE_API_BASE } from '@/sde/sdeApi';
import { db } from '@/db';
import { searchBuildLocations } from './searchBuildLocations';

const server = setupServer();
const CHAR_ID = 91;

const AZBEL_ID = 1035466617946;
const FORTIZAR_ID = 1035466617947;
const JITA_44 = 60003760;

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' });
  configureEsi({ getToken: async () => 'token' });
});
afterEach(() => server.resetHandlers());
afterAll(() => {
  server.close();
  configureEsi({ getToken: null });
});
beforeEach(async () => {
  await db.esiCache.clear();
});

function searchHandler(body: Record<string, number[]>, onCall?: (url: URL) => void) {
  return http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/search`, ({ request }) => {
    onCall?.(new URL(request.url));
    return HttpResponse.json(body);
  });
}

const structureHandler = http.get(`${ESI_BASE_URL}/universe/structures/:id`, ({ params }) => {
  const id = Number(params.id);
  if (id === AZBEL_ID) {
    return HttpResponse.json({
      name: 'K2-18 R&D',
      owner_id: 98,
      solar_system_id: 30003888,
      type_id: 35826,
    });
  }
  return HttpResponse.json({
    name: 'K2-18 Market',
    owner_id: 98,
    solar_system_id: 30003888,
    type_id: 35833,
  });
});

const JITA_44_NAME = 'Jita IV - Moon 4 - Caldari Navy Assembly Plant';

const namesHandler = http.post(`${ESI_BASE_URL}/universe/names`, async ({ request }) => {
  const ids = (await request.json()) as number[];
  return HttpResponse.json(
    ids.map((id) => ({
      id,
      name: id === JITA_44 ? JITA_44_NAME : `Station ${id}`,
      category: 'station',
    }))
  );
});

const sdeHandlers = [
  namesHandler,
  ...sdeRecords({
    [`npcStations/${JITA_44}`]: { solarSystemID: 30000142, typeID: 1529 },
    'mapSolarSystems/30003888': { name: { en: 'Badivefi' }, securityStatus: 0.6587 },
    'mapSolarSystems/30000142': { name: { en: 'Jita' }, securityStatus: 0.9459 },
  }),
];

describe('searchBuildLocations', () => {
  it('turns a structure hit into every field picking it would set', async () => {
    server.use(searchHandler({ structure: [AZBEL_ID] }), structureHandler, ...sdeHandlers);

    expect(await searchBuildLocations(CHAR_ID, 'K2-18', 'manufacturing')).toEqual([
      {
        structureId: AZBEL_ID,
        name: 'K2-18 R&D',
        facility: 'azbel',
        systemId: 30003888,
        systemName: 'Badivefi',
        security: 'highsec',
      },
    ]);
  });

  it('finds NPC stations too, as the npcStation facility', async () => {
    server.use(searchHandler({ station: [JITA_44] }), ...sdeHandlers);

    const [found] = await searchBuildLocations(CHAR_ID, 'Jita IV', 'manufacturing');

    expect(found).toMatchObject({
      facility: 'npcStation',
      systemName: 'Jita',
      security: 'highsec',
    });
  });

  it('drops a structure that cannot host a manufacturing job', async () => {
    server.use(
      searchHandler({ structure: [AZBEL_ID, FORTIZAR_ID] }),
      structureHandler,
      ...sdeHandlers
    );

    const found = await searchBuildLocations(CHAR_ID, 'K2-18', 'manufacturing');

    expect(found.map((o) => o.name)).toEqual(['K2-18 R&D']);
  });

  it('survives a structure that left the ACL between the search and the lookup', async () => {
    server.use(
      searchHandler({ structure: [AZBEL_ID, FORTIZAR_ID] }),
      http.get(`${ESI_BASE_URL}/universe/structures/:id`, ({ params }) =>
        Number(params.id) === AZBEL_ID
          ? HttpResponse.json({
              name: 'K2-18 R&D',
              owner_id: 98,
              solar_system_id: 30003888,
              type_id: 35826,
            })
          : HttpResponse.json({ error: 'Forbidden' }, { status: 403 })
      ),
      ...sdeHandlers
    );

    expect(
      (await searchBuildLocations(CHAR_ID, 'K2-18', 'manufacturing')).map((o) => o.name)
    ).toEqual(['K2-18 R&D']);
  });

  it('caps the lookups across both categories, not once each', async () => {
    const many = (base: number) => Array.from({ length: 20 }, (_, i) => base + i);
    let lookups = 0;
    server.use(
      searchHandler({ station: many(60000000), structure: many(1035000000000) }),
      http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/npcStations/:file`, () => {
        lookups += 1;
        return HttpResponse.json({ solarSystemID: 30000142, typeID: 1529 });
      }),
      http.get(`${ESI_BASE_URL}/universe/structures/:id`, ({ params }) => {
        lookups += 1;
        return HttpResponse.json({
          name: `Structure ${params.id}`,
          owner_id: 98,
          solar_system_id: 30003888,
          type_id: 35826,
        });
      }),
      ...sdeHandlers
    );

    const found = await searchBuildLocations(CHAR_ID, 'Common', 'manufacturing');

    expect(lookups).toBe(15);
    expect(found).toHaveLength(15);
    expect(found.some((o) => o.facility === 'npcStation')).toBe(true);
    expect(found.some((o) => o.facility === 'azbel')).toBe(true);
  });

  it('passes the abort signal through, so a superseded query stops fetching', async () => {
    const controller = new AbortController();
    server.use(
      http.get(`${ESI_BASE_URL}/characters/${CHAR_ID}/search`, async () => {
        controller.abort();
        return HttpResponse.json({ structure: [AZBEL_ID] });
      }),
      structureHandler,
      ...sdeHandlers
    );

    await expect(
      searchBuildLocations(CHAR_ID, 'K2-18', 'manufacturing', controller.signal)
    ).rejects.toThrow();
  });

  it('never calls ESI below the three-character floor ESI itself enforces', async () => {
    expect(await searchBuildLocations(CHAR_ID, 'K2', 'manufacturing')).toEqual([]);
    expect(await searchBuildLocations(CHAR_ID, '   ', 'manufacturing')).toEqual([]);
  });

  it('drops NPC stations and manufacturing structures for a reaction search (issue #460)', async () => {
    const TATARA_ID = 1035466617948;
    server.use(
      searchHandler({ station: [JITA_44], structure: [AZBEL_ID, TATARA_ID] }),
      http.get(`${ESI_BASE_URL}/universe/structures/:id`, ({ params }) =>
        Number(params.id) === TATARA_ID
          ? HttpResponse.json({
              name: 'A Tatara',
              owner_id: 98,
              solar_system_id: 30003888,
              type_id: 35836,
            })
          : HttpResponse.json({
              name: 'K2-18 R&D',
              owner_id: 98,
              solar_system_id: 30003888,
              type_id: 35826,
            })
      ),
      ...sdeHandlers
    );

    const found = await searchBuildLocations(CHAR_ID, 'K2-18', 'reaction');

    expect(found.map((o) => o.facility)).toEqual(['tatara']);
  });

  it('asks only for the two categories a job can run in', async () => {
    const seen = vi.fn<(url: URL) => void>();
    server.use(searchHandler({}, seen), ...sdeHandlers);

    await searchBuildLocations(CHAR_ID, 'K2-18', 'manufacturing');

    const url = seen.mock.calls[0]?.[0];
    expect(url?.searchParams.get('categories')).toBe('station,structure');
    expect(url?.searchParams.get('search')).toBe('K2-18');
  });
});
