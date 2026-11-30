/**
 * CL-B6: Mining Survey and Tax for the B6 tutorial clip. Arden pastes three Mining Surveyor scans of a moon chunk
 * (stamped 5 minutes apart in Firestore), and has three days of moon ore at Sarekuwa that are still Unassigned.
 * A Payee, Lanternhold Moons at 10%, is set up in Dexie. Never wipes the emulator.
 */
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { hideSandboxNoise } from '../../recorder';
import { openWorld } from '../world';
import { ARDEN, SYSTEMS } from '../cast';
import { installMint } from './D13-callables';
import { registerOrePrices, ORE } from './V7-data';

const require = createRequire(fileURLToPath(new URL('../../../../../functions/package.json', import.meta.url)));
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
export const LANTERNHOLD = { id: 98_000_401, name: 'Lanternhold Moons', ticker: 'LHMN' } as const;
const DAY = 86_400_000;
const MIN = 60_000;

const ROCKS: { ore: string; typeId: number; v1: number; km: number }[] = [
  { ore: 'Zeolites', typeId: ORE.zeolites, v1: 260_000, km: 11 },
  { ore: 'Zeolites', typeId: ORE.zeolites, v1: 190_000, km: 17 },
  { ore: 'Sylvite', typeId: ORE.sylvite, v1: 240_000, km: 9 },
  { ore: 'Sylvite', typeId: ORE.sylvite, v1: 150_000, km: 23 },
  { ore: 'Bitumens', typeId: ORE.bitumens, v1: 280_000, km: 14 },
  { ore: 'Coesite', typeId: ORE.coesite, v1: 210_000, km: 28 },
];
const PRICE: Record<string, number> = { Zeolites: 1210, Sylvite: 1480, Bitumens: 990, Coesite: 1120 };
const MINED = [0, 0.031, 0.064];
const n = (x: number) => x.toLocaleString('en-US');

export function scanText(which: 0 | 1 | 2): string {
  return ROCKS.map((r, i) => {
    const share = MINED[which]! * (0.75 + (i % 3) * 0.2);
    const volume = Math.round((r.v1 * (1 - share)) / 10) * 10;
    const units = volume / 10;
    return `${r.ore}\t${n(units)}\t${n(volume)} m3\t${n(units * PRICE[r.ore]!)}.00 ISK\t${r.km} km`;
  }).join('\n');
}

const utcDate = (back: number) => new Date(Date.now() - back * DAY).toISOString().slice(0, 10);

function miningLedger() {
  const rows: { date: string; quantity: number; solar_system_id: number; type_id: number }[] = [];
  const days: [number, [number, number][]][] = [
    [3, [[ORE.zeolites, 18_400], [ORE.sylvite, 12_900], [ORE.bitumens, 9_600]]],
    [2, [[ORE.zeolites, 21_300], [ORE.coesite, 8_700], [ORE.bitumens, 14_200]]],
    [1, [[ORE.sylvite, 16_800], [ORE.zeolites, 11_500], [ORE.coesite, 10_100]]],
  ];
  for (const [back, ores] of days) for (const [type_id, quantity] of ores) rows.push({ date: utcDate(back), quantity, solar_system_id: SYSTEMS.sarekuwa, type_id });
  return rows;
}

export async function openB6(page: Page, path: string): Promise<void> {
  registerOrePrices();
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openWorld(page, path, {
    active: 'arden',
    warm: false,
    before: async (p) => {
      await installMint(p);
      await p.route('https://esi.evetech.net/**', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const pathName = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
        const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', headers: { ...CORS, 'x-pages': '1' }, body: JSON.stringify(body) });
        if (pathName === `/characters/${ARDEN.id}/mining` || pathName === `/characters/${ARDEN.id}/mining/`) return json(miningLedger());
        if (pathName === `/corporations/${LANTERNHOLD.id}` || pathName === `/corporations/${LANTERNHOLD.id}/`)
          return json({ name: LANTERNHOLD.name, ticker: LANTERNHOLD.ticker, ceo_id: 95_400_301, creator_id: 95_400_301, member_count: 23, tax_rate: 0.1, date_founded: '2021-06-02T18:00:00Z' });
        if (pathName === '/universe/names' && request.method() === 'POST') {
          const ids = request.postDataJSON() as number[];
          if (ids.includes(LANTERNHOLD.id)) {
            const response = await route.fetch().catch(() => null);
            const rest = response && response.ok() ? ((await response.json()) as { id: number }[]).filter((x) => x.id !== LANTERNHOLD.id) : [];
            return json([...rest, { id: LANTERNHOLD.id, name: LANTERNHOLD.name, category: 'corporation' }]);
          }
        }
        return route.fallback();
      });
      await p.addInitScript(() => {
        const swap = (node: Node) => {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          for (let c = walker.nextNode(); c; c = walker.nextNode()) {
            const text = c.nodeValue ?? '';
            if (text.includes(location.origin)) c.nodeValue = text.split(location.origin).join('https://neocomdesk.com');
          }
        };
        new MutationObserver((records) => {
          for (const r of records) {
            if (r.type === 'characterData') swap(r.target);
            else r.addedNodes.forEach((a) => swap(a));
          }
        }).observe(document, { childList: true, subtree: true, characterData: true });
        if (navigator.clipboard) {
          const writeText = navigator.clipboard.writeText.bind(navigator.clipboard);
          navigator.clipboard.writeText = (text: string) => writeText(text.split(location.origin).join('https://neocomdesk.com'));
        }
      });
    },
  });
  await seedPayee(page);
}

export async function respaceScans(page: Page, gapMinutes = 20): Promise<void> {
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
  if (getApps().length === 0) initializeApp({ projectId: 'demo-neocom-desk' });
  const db = getFirestore();
  const shares = await db.collection('shares').where('type', '==', 'survey').get();
  const newest = shares.docs.sort((x: { createTime: { toMillis(): number } }, y: { createTime: { toMillis(): number } }) => y.createTime.toMillis() - x.createTime.toMillis())[0];
  if (!newest) return;
  const scans = (await newest.ref.collection('surveyScans').get()).docs.sort((x: { createTime: { toMillis(): number } }, y: { createTime: { toMillis(): number } }) => x.createTime.toMillis() - y.createTime.toMillis());
  const now = Date.now();
  for (let i = 0; i < scans.length; i++) await scans[i].ref.update({ createdAt: Timestamp.fromMillis(now - (scans.length - i) * gapMinutes * MIN) });
  await page.evaluate(async () => {
    const store = (await import('/src/features/survey/surveyStore.ts')) as { forgetSurveyCache(): void };
    store.forgetSurveyCache();
  });
}

async function seedPayee(page: Page): Promise<void> {
  await page.evaluate(async (payee) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['payees'], 'readwrite');
      tx.objectStore('payees').put(payee);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, { id: 'payee-lanternhold', characterId: ARDEN.id, name: LANTERNHOLD.name, defaultTaxPct: 10, entityId: LANTERNHOLD.id, entityKind: 'corporation', hubId: 'jita', updatedAt: Date.now() });
}
