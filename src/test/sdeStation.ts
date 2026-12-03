import { http, HttpResponse, type RequestHandler } from 'msw';
import { ESI_BASE_URL } from '@/esi/client';
import { SDE_API_BASE } from '@/sde/sdeApi';
import { SDE_TEST_RELEASE } from '@/test/msw';

export function sdeStationHandlers(
  stationId: number,
  name: string,
  systemId: number,
  typeId = 1
): RequestHandler[] {
  return [
    http.get(`${SDE_API_BASE}/${SDE_TEST_RELEASE}/npcStations/${stationId}.json`, () =>
      HttpResponse.json({ solarSystemID: systemId, typeID: typeId })
    ),
    http.post(`${ESI_BASE_URL}/universe/names`, async ({ request }) => {
      const ids = (await request.clone().json()) as number[];
      if (!ids.includes(stationId)) return undefined;
      return HttpResponse.json([{ id: stationId, name, category: 'station' }]);
    }),
  ];
}
