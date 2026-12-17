import { worldNow } from './clock';
import { DAY_MS } from '../../../../src/lib/age';
import type { Page } from '@playwright/test';
import { EXP_SECONDS } from '../../../../e2e/support/mockSso';
import { SCOPES } from '../../../../e2e/support/fixtureData';
import { SCOPE_GROUPS } from '../../../../src/esi/registry';
import { scopesForGroup } from '../../../../src/esi/scopes';
import { CAST, type CastMember } from './cast';

const BLANK_PATH = '__world-seed-blank';
const SEEDED_STORES = {
  characters: 'characterId',
  tokens: 'characterId',
  settings: 'key',
} as const;
const SEEDED_IDB_VERSION = 10;
const ACTIVE_CHARACTER_KEY = 'activeCharacterId';

function base64url(json: unknown): string {
  return Buffer.from(JSON.stringify(json), 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function accessTokenFor(member: CastMember, scopes: readonly string[]): string {
  const header = base64url({ alg: 'RS256', typ: 'JWT' });
  const payload = base64url({
    sub: `CHARACTER:EVE:${member.id}`,
    name: member.name,
    owner: member.ownerHash,
    exp: EXP_SECONDS,
    scp: [...scopes],
    iss: 'login.eveonline.com',
  });
  return `${header}.${payload}.fakesig`;
}

export interface SeedPayload {
  stores: Record<string, string>;
  idbVersion: number;
  characters: { characterId: number; name: string; ownerHash: string; addedAt: number }[];
  tokens: {
    characterId: number;
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
    scopes: string[];
  }[];
  settings: readonly { key: string; value: unknown }[];
}

export const ALL_SCOPES: readonly string[] = [
  ...new Set([...SCOPES, ...SCOPE_GROUPS.flatMap((group) => scopesForGroup(group))]),
];

export interface SeedOptions {
  activeId: number | null;
  scopes: readonly string[];
  settings: readonly { key: string; value: unknown }[];
  pilots?: readonly CastMember[];
}

export function buildSeedPayload(options: SeedOptions, now: number): SeedPayload {
  const pilots = options.pilots ?? CAST;
  return {
    stores: SEEDED_STORES,
    idbVersion: SEEDED_IDB_VERSION,
    characters: pilots.map((member, index) => ({
      characterId: member.id,
      name: member.name,
      ownerHash: member.ownerHash,
      addedAt: now - (400 - index * 60) * DAY_MS,
    })),
    tokens: pilots.map((member) => ({
      characterId: member.id,
      accessToken: accessTokenFor(member, options.scopes),
      refreshToken: `fake-refresh-${member.id}`,
      expiresAt: EXP_SECONDS * 1000,
      scopes: [...options.scopes],
    })),
    settings: [
      { key: ACTIVE_CHARACTER_KEY, value: options.activeId },
      { key: 'sync.navHidden', value: [] },
      { key: 'hintCounts', value: { rowHint: 1, goTo: 1, columnPickerHint: 1 } },
      ...options.settings,
    ],
  };
}

export async function seedWorldAndGoto(
  page: Page,
  path: string,
  options: SeedOptions
): Promise<void> {
  await page.route(`**/${BLANK_PATH}`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' })
  );
  await page.goto(`./${BLANK_PATH}`);
  const payload = buildSeedPayload(options, worldNow());
  await page.evaluate(async (seed: SeedPayload) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom', seed.idbVersion);
      request.onupgradeneeded = () => {
        for (const [name, keyPath] of Object.entries(seed.stores)) {
          request.result.createObjectStore(name, { keyPath });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(Object.keys(seed.stores), 'readwrite');
      for (const character of seed.characters) tx.objectStore('characters').put(character);
      for (const token of seed.tokens) tx.objectStore('tokens').put(token);
      for (const setting of seed.settings) tx.objectStore('settings').put(setting);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, payload);
  await page.goto(path);
}

export async function putRows(
  page: Page,
  store: string,
  rows: readonly object[],
  options: { clear?: boolean } = {}
): Promise<void> {
  await page.evaluate(
    async ({ storeName, items, clear }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(storeName, 'readwrite');
        if (clear) tx.objectStore(storeName).clear();
        for (const item of items) tx.objectStore(storeName).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }).finally(() => database.close());
    },
    { storeName: store, items: [...rows], clear: options.clear === true }
  );
}

export const setSetting = (page: Page, key: string, value: unknown): Promise<void> =>
  putRows(page, 'settings', [{ key, value }]);
