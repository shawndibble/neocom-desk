import type { Page, Route } from '@playwright/test';
import { CORPORATION_ID, IMPLANT_DESCRIPTIONS, IMPLANT_IDS, IMPLANT_NAMES } from './fixtureData';

const SDE_RELEASE = '20260101T000000Z';
const CORS = { 'Access-Control-Allow-Origin': '*' };
const RECORD_PATH = /^\/tranquility\/[^/]+\/(\w+)\/(\d+)\.json$/;

export type SdeRecord = Record<string, unknown>;
export type SdeLookup = (id: number) => SdeRecord | null | undefined;

export function sdeJson(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers: CORS,
    body: JSON.stringify(body),
  });
}

export function sdeNotFound(route: Route) {
  return sdeJson(route, { error: 'Not found' }, 404);
}

export async function answerSde(page: Page, table: string, lookup: SdeLookup): Promise<void> {
  await page.route(
    (url) => url.host === 'sde.evetech.net' && RECORD_PATH.exec(url.pathname)?.[1] === table,
    (route) => {
      const id = Number(RECORD_PATH.exec(new URL(route.request().url()).pathname)![2]);
      const record = lookup(id);
      return record ? sdeJson(route, record) : sdeNotFound(route);
    }
  );
}

export function sdeType(
  typeId: number,
  name: string,
  groupID = 46,
  extra: SdeRecord = {}
): SdeRecord {
  return {
    typeID: typeId,
    name: { en: name },
    description: { en: '' },
    groupID,
    published: true,
    ...extra,
  };
}

export async function installSdeMock(page: Page): Promise<void> {
  await page.route('https://sde.evetech.net/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/tranquility/latest/') return sdeJson(route, { release: SDE_RELEASE });
    return sdeNotFound(route);
  });
  await answerSde(page, 'types', (id) =>
    IMPLANT_IDS.includes(id)
      ? sdeType(id, IMPLANT_NAMES[id], 300, { description: { en: IMPLANT_DESCRIPTIONS[id] } })
      : null
  );
  await answerSde(page, 'typeDogma', (id) =>
    IMPLANT_IDS.includes(id) ? { typeID: id, dogmaAttributes: [], dogmaEffects: [] } : null
  );
  await answerSde(page, 'groups', (id) => ({
    groupID: id,
    name: { en: `Group ${id}` },
    categoryID: 7,
    published: true,
  }));
  await answerSde(page, 'mapRegions', (id) => ({ regionID: id, name: { en: `Region ${id}` } }));
  await answerSde(page, 'npcStations', () => ({
    solarSystemID: 30000142,
    typeID: 52678,
    ownerID: CORPORATION_ID,
  }));
}
