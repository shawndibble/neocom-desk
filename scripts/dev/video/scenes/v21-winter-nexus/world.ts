import { readFileSync } from 'node:fs';
import type { Page, Route } from '@playwright/test';
import { hideSandboxNoise } from '../../kit/recorder';
import { PLACES } from '../../world/assets';
import { BASE_PRICE } from '../../world/catalog';
import { ARDEN } from '../../world/cast';
import { UNTRADED_TYPES } from '../../world/market';
import { openWorld } from '../../world/world';

export const SYS = {
  nourvukaiken: 30001376,
  kaimon: 30002751,
  kausaaja: 30002749,
  oiniken: 30002750,
  alikara: 30002754,
  auviken: 30002744,
  ahynada: 30002752,
  aikoro: 30002753,
  isaziwa: 30002739,
  vellaine: 30001380,
  isanamo: 30001389,
  newCaldari: 30000145,
  jita: 30000142,
} as const;

export const NEXUS_FREENET = 1000513;
const CRYO = 98990;
const TRUE_CRYO = 98991;

for (const id of [CRYO, TRUE_CRYO]) UNTRADED_TYPES.add(id);
PLACES[ARDEN.id][0].stacks.push([CRYO, 4_200], [TRUE_CRYO, 18]);
Object.assign(BASE_PRICE, {
  98828: 46_500_000,
  98827: 17_200_000,
  98826: 5_400_000,
  98816: 63_000_000,
  98831: 88_000_000,
  2948: 2_200_000_000,
  91174: 378_200_000,
  98722: 26_000_000,
  98714: 8_400_000,
  98723: 31_000_000,
  98240: 1_250_000,
  98236: 940_000,
  2109: 1_149_000,
  12066: 319_400,
  10836: 43_910,
  57486: 94_690,
  57478: 53_460,
});

const SYSTEMS = JSON.parse(
  readFileSync(new URL('../../../../../public/data/market/systems.json', import.meta.url), 'utf8')
) as { id: number }[];

const NPC_KILLS: Record<number, number> = {
  [SYS.kaimon]: 168,
  [SYS.kausaaja]: 6,
  [SYS.oiniken]: 121,
  [SYS.alikara]: 94,
  [SYS.auviken]: 77,
  [SYS.ahynada]: 436,
  [SYS.aikoro]: 102,
  [SYS.isaziwa]: 58,
  [SYS.vellaine]: 133,
  [SYS.isanamo]: 81,
  [SYS.newCaldari]: 12,
};
const JUMPS: Record<number, number> = {
  [SYS.kaimon]: 74,
  [SYS.kausaaja]: 9,
  [SYS.oiniken]: 61,
  [SYS.alikara]: 48,
  [SYS.auviken]: 35,
  [SYS.ahynada]: 212,
  [SYS.aikoro]: 57,
  [SYS.isaziwa]: 66,
  [SYS.vellaine]: 52,
  [SYS.isanamo]: 140,
  [SYS.newCaldari]: 1480,
  [SYS.jita]: 3920,
};
const SHIP_KILLS: Record<number, number> = {
  [SYS.ahynada]: 2,
  [SYS.vellaine]: 3,
  [SYS.newCaldari]: 1,
  [SYS.jita]: 9,
};

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { ...ACAO, 'x-pages': '1' },
    body: JSON.stringify(body),
  });
const esi = (path: string) =>
  new RegExp(`^https://esi\\.evetech\\.net/(?:[^/]+/)?${path}/?(?:\\?.*)?$`);

const offer = (id: number, type: number, items: [number, number][], qty = 1) => ({
  offer_id: id,
  type_id: type,
  quantity: qty,
  lp_cost: 0,
  isk_cost: 0,
  required_items: items.map(([type_id, quantity]) => ({ type_id, quantity })),
});

const EVENT_OFFERS = [
  offer(97001, 99053, [[CRYO, 1000]]),
  offer(97002, 99052, [[CRYO, 600]]),
  offer(97003, 99051, [[CRYO, 300]]),
  offer(97004, 99056, [[CRYO, 1200]]),
  offer(97005, 99058, [[CRYO, 2500]]),
  offer(97006, 2949, [[CRYO, 10000]]),
  offer(97007, 98240, [[CRYO, 60]], 3),
  offer(97008, 98236, [[CRYO, 45]], 3),
  offer(97011, 91175, [[TRUE_CRYO, 400]]),
  offer(97012, 98768, [[TRUE_CRYO, 40]]),
  offer(97013, 98760, [[TRUE_CRYO, 25]]),
  offer(97015, CRYO, [[TRUE_CRYO, 1]], 3),
];

const NAMES: Record<number, string> = {
  [CRYO]: 'Cryonic Component',
  [TRUE_CRYO]: 'True Cryonic Component',
};

const noise = (id: number, mod: number) => ((id * 2654435761) >>> 0) % mod;

async function installEvent(page: Page) {
  await page.route(esi('universe/system_kills'), (route) =>
    json(
      route,
      SYSTEMS.map((s) => ({
        system_id: s.id,
        ship_kills: SHIP_KILLS[s.id] ?? (noise(s.id, 23) === 0 ? 1 : 0),
        pod_kills: 0,
        npc_kills: NPC_KILLS[s.id] ?? noise(s.id, 9) * noise(s.id + 7, 7),
      }))
    )
  );
  await page.route(esi('universe/system_jumps'), (route) =>
    json(
      route,
      SYSTEMS.map((s) => ({ system_id: s.id, ship_jumps: JUMPS[s.id] ?? 8 + noise(s.id, 90) }))
    )
  );
  await page.route(esi(`loyalty/stores/${NEXUS_FREENET}/offers`), (route) =>
    json(route, EVENT_OFFERS)
  );
  await page.route(esi(`corporations/${NEXUS_FREENET}`), (route) =>
    json(route, { name: 'Nexus FreeNet', ticker: 'NFN', member_count: 0, ceo_id: 1, tax_rate: 0 })
  );
  await page.route(esi('universe/names'), async (route) => {
    const ids = (route.request().postDataJSON() as number[]) ?? [];
    const ours = ids.filter((id) => NAMES[id] !== undefined);
    if (ours.length === 0) return route.fallback();
    return json(
      route,
      ours.map((id) => ({ id, name: NAMES[id], category: 'inventory_type' }))
    );
  });
}

export async function openV21(page: Page, path: string, systemId: number) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, { warm: false, systemId, before: installEvent });
}
