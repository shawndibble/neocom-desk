import type { Page } from '@playwright/test';
import { ARDEN } from '../../world/cast';
import { putRows } from '../../world/seed';
import { SKILLS, characterSkills } from '../../world/skills';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import { CHARACTER_NAME } from '../../../../../e2e/support/fixtureData';
import {
  SEEDED_OP,
  fleetOps,
  installFleetEsi,
  installRecentLosses,
} from '../../../sandbox/fleetSeed';

const SWAPS: [string, string][] = [
  ['Ferox Railguns', 'Caracal Missiles'],
  ['Scimitar Shield', 'Osprey Logi'],
  ['Sabre Bubbles', 'Condor Tackle'],
  ['Home defence: Ferox roam', 'Sunday Tama roam'],
  [CHARACTER_NAME, 'Arden Kessil'],
  ['Test Corp', 'Halcyon Forge Industries'],
  ['"shipTypeId":16227', '"shipTypeId":621'],
  ['"shipTypeId":11978', '"shipTypeId":11993'],
  ['"shipTypeId":22456', '"shipTypeId":583'],
  ['1DQ1-A', 'Nourvukaiken'],
  ['Kade’s Friday roam', 'Sunday Tama roam'],
  ['Aria Vance', 'Arden Kessil'],
  ['250mm Railgun II', 'Heavy Missile Launcher II'],
  ['Large Shield Extender II', 'Medium Shield Extender II'],
  ['10MN Afterburner II', '1MN Afterburner II'],
  ['Magnetic Field Stabilizer II', 'Ballistic Control System II'],
  ['Ferox', 'Caracal'],
];

export function v22Ops() {
  let text = JSON.stringify(fleetOps(SCENE_AT));
  for (const [from, to] of SWAPS) text = text.split(from).join(to);
  const ops = JSON.parse(text) as Record<string, unknown>[];
  const live = ops.find((op) => op.id === SEEDED_OP.live)!;
  const started = SCENE_AT - 95 * 60_000;
  const idOf = (pilot: string) =>
    (live.signUps as { name: string; characterId: number }[]).find((row) => row.name === pilot)!
      .characterId;
  const claim = (
    killmailId: number,
    characterId: number,
    name: string,
    shipTypeId: number,
    classId: number,
    valueIsk: number,
    minutes: number
  ) => ({
    characterId,
    name,
    killmailId,
    killmailHash: 'a'.repeat(40),
    killedAt: started + minutes * 60_000,
    shipTypeId,
    classId,
    valueIsk,
    filedAt: SCENE_AT - 20 * 60_000,
    state: 'pending',
    amountIsk: null,
    reason: null,
    decidedAt: null,
    paidAt: null,
  });
  const ended = {
    ...live,
    id: POST_OP,
    startsAt: started,
    startedAt: started,
    endedAt: SCENE_AT - 25 * 60_000,
    trackStatus: 'off',
    attendance: {
      ...(live.attendance as { pilots: { spans: object[] }[] }),
      lastReadAt: SCENE_AT - 25 * 60_000,
      pilots: (live.attendance as { pilots: { spans: object[] }[] }).pilots.map((pilot) => ({
        ...pilot,
        spans: pilot.spans.map((span) => ({ ...span, from: started, to: SCENE_AT - 25 * 60_000 })),
      })),
    },
    audience: { kind: 'link', id: null, name: '' },
    reimbursement: {
      name: 'Roam',
      percentage: 100,
      maxIsk: 30_000_000,
      windowDays: 7,
      overrides: [],
    },
    claims: [
      claim(130_000_201, idOf('Juno Castellan'), 'Juno Castellan', 621, 26, 21_400_000, 40),
      claim(130_000_202, idOf('Kess Hollis'), 'Kess Hollis', 627, 26, 14_900_000, 52),
    ],
  };
  for (const op of ops) {
    const pilots = (op.attendance as { pilots: { characterId: number }[] } | undefined)?.pilots;
    if (op.id !== live.id && pilots?.some((pilot) => pilot.characterId === idOf('Juno Castellan')))
      op.audience = { kind: 'corp', id: '98000000', name: 'Halcyon Forge Industries' };
  }
  return [...ops, ended];
}

async function putOps(page: Page, ops: unknown[]): Promise<void> {
  await page.evaluate(async (rows) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['fleetOps'], 'readwrite');
      for (const op of rows) tx.objectStore('fleetOps').put(op);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, ops);
}

const CORS_HEADERS = { 'access-control-allow-origin': '*' };

const killEntry = (id: number, daysAgo: number, ship: number) => ({
  killmail_id: 140_000_000 + id,
  killmail_time: new Date(SCENE_AT - daysAgo * 86_400_000).toISOString(),
  solar_system_id: 30002813,
  zkb: { hash: `${'b'.repeat(39)}${id % 10}`, totalValue: 48_000_000 + id * 1_000_000 },
  victim: { ship_type_id: ship, damage_taken: 5000, character_id: 95_000_000 + id },
  attackers: [{ final_blow: true, damage_done: 5000, ship_type_id: 22456 }],
});

const SHORT_SKILLS = new Set(['Shield Emission Systems', 'Remote Shield Booster']);

async function installShortSkills(page: Page): Promise<void> {
  await page.route(
    new RegExp(`esi\\.evetech\\.net/(latest/)?characters/${ARDEN.id}/skills/?(\\?.*)?$`),
    async (route) => {
      const shortIds = new Set(SKILLS.filter((s) => SHORT_SKILLS.has(s.name)).map((s) => s.typeID));
      const base = characterSkills(ARDEN.id);
      const skills = base.skills.map((entry) =>
        shortIds.has(entry.skill_id)
          ? { ...entry, trained_skill_level: 2, active_skill_level: 2 }
          : entry
      );
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: CORS_HEADERS,
        body: JSON.stringify({ ...base, skills }),
      });
    }
  );
}

async function installStranger(page: Page): Promise<void> {
  await page.route(/esi\.evetech\.net\/(latest\/)?characters\/\d+\/?(\?.*)?$/, async (route) => {
    const id = Number(/characters\/(\d+)/.exec(route.request().url())![1]);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: CORS_HEADERS,
      body: JSON.stringify({
        name: id === 91_000_009 ? 'Juno Castellan' : `Pilot ${id}`,
        corporation_id: 98_000_000,
        birthday: new Date(SCENE_AT - 400 * 86_400_000).toISOString(),
        security_status: 1.2,
        gender: 'female',
        race_id: 1,
        bloodline_id: 1,
      }),
    });
  });
  await page.route(/esi\.evetech\.net\/(latest\/)?corporations\/\d+\/?(\?.*)?$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: CORS_HEADERS,
      body: JSON.stringify({ name: 'Halcyon Forge Industries', ticker: 'HFI', member_count: 40 }),
    });
  });
  await page.route(/zkillboard\.com\/api\/(kills|losses)\/characterID\//, async (route) => {
    const kills = route.request().url().includes('/kills/');
    const rows = kills
      ? Array.from({ length: 11 }, (_, i) => killEntry(i, 3 + i * 7, 621))
      : [killEntry(50, 11, 22456), killEntry(51, 40, 22456)];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: CORS_HEADERS,
      body: JSON.stringify(rows),
    });
  });
  await page.route(
    /esi\.evetech\.net\/(latest\/)?characters\/\d+\/corporationhistory/,
    async (route) => {
      const at = (days: number) => new Date(SCENE_AT - days * 86_400_000).toISOString();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: CORS_HEADERS,
        body: JSON.stringify([
          { record_id: 3, corporation_id: 98_000_101, start_date: at(26) },
          { record_id: 2, corporation_id: 98_000_102, start_date: at(94) },
          { record_id: 1, corporation_id: 98_000_103, start_date: at(150) },
        ]),
      });
    }
  );
}

export const POST_OP = 'f1ee7000-0000-4000-8000-000000000122';
export const SCENE_AT = Date.parse('2026-12-20T17:00:00Z');

const SAVED_FITS = [
  {
    id: 'v22-fit-caracal',
    name: 'Caracal Missiles',
    code: '[Caracal, Caracal Missiles]\nDamage Control II\nBallistic Control System II\nBallistic Control System II\n\n1MN Afterburner II\nMedium Shield Extender II\n\nHeavy Missile Launcher II\nHeavy Missile Launcher II\nHeavy Missile Launcher II\nHeavy Missile Launcher II\nHeavy Missile Launcher II',
  },
  {
    id: 'v22-fit-osprey',
    name: 'Osprey Logi',
    code: '[Osprey, Osprey Logi]\nDamage Control II\n\n1MN Afterburner II\nMedium Shield Extender II\n\nMedium Remote Shield Booster II\nMedium Remote Shield Booster II',
  },
  {
    id: 'v22-fit-condor',
    name: 'Condor Tackle',
    code: '[Condor, Condor Tackle]\nDamage Control II\n\n1MN Afterburner II\nWarp Scrambler II\nStasis Webifier II\n\nLight Missile Launcher II',
  },
].map((fit) => ({ ...fit, characterId: ARDEN.id, updatedAt: SCENE_AT - 86_400_000 }));

export const scene: Scene = {
  at: SCENE_AT,
  active: ARDEN,
  warm: false,
  install: async (page: Page) => {
    await installFleetEsi(page, { 16227: 621, 11978: 11993, 22456: 583 });
    await installRecentLosses(page);
    await installStranger(page);
    await installShortSkills(page);
  },
  afterOpen: async (page: Page) => {
    await putOps(page, v22Ops());
    const rows = await page.evaluate(async (fits) => {
      type Mod = Record<string, (...args: unknown[]) => unknown>;
      const load = (path: string) => import(path) as Promise<Mod>;
      const [eft, share, mapper, names, sde, muta] = await Promise.all([
        load('/src/engine/srpDoctrineFit.ts'),
        load('/src/engine/fittings/fittingShare.ts'),
        load('/src/engine/fittings/shareMapper.ts'),
        load('/src/features/skills/typeCatalog.ts'),
        load('/src/sde/loadSde.ts'),
        load('/src/features/abyssal/mutaplasmidData.ts'),
      ]);
      const typeByName = await names.loadItemNameMap();
      const slots = await sde.loadFittingSlots();
      const mutaplasmids = await (muta.loadMutaplasmidLookup() as Promise<unknown>).catch(
        () => undefined
      );
      const out = [];
      for (const fit of fits) {
        const loaded = eft.doctrineFitFromEft(fit.code, typeByName, slots, mutaplasmids) as {
          ok: boolean;
          fitting: unknown;
        };
        if (!loaded.ok) continue;
        const encoded = (await share.encodeFittingShare(
          mapper.fittingToShareInput(loaded.fitting)
        )) as { ok: boolean; payload: string };
        if (encoded.ok) out.push({ ...fit, code: encoded.payload });
      }
      return out;
    }, SAVED_FITS);
    await putRows(page, 'fittings', rows);
  },
};

export const openV22 = (page: Page, path: string, options: SceneOptions = {}) =>
  openScene(page, path, scene, options);
