import type { Page } from '@playwright/test';
import { CHARACTER_ID, CHARACTER_NAME, CORPORATION_ID } from '../../../e2e/support/fixtureData';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../src/lib/age';
import { EMPTY_ATTENDANCE } from '../../../src/engine/fleets/attendance';
import type {
  FleetAudience,
  FleetFit,
  FleetOp,
  FleetRole,
  FleetSignUp,
} from '../../../src/engine/fleets/types';
import { nameFor } from './socialEsi';

const FLEET_ID = 1_100_000_000_001;
const PILOT = (n: number) => 91_000_000 + n;
const FIRST = ['Kess', 'Orin', 'Tavi', 'Mira', 'Bram', 'Sela', 'Dray', 'Nils', 'Vara', 'Holt'];
const LAST = ['Arkan', 'Belmar', 'Corro', 'Denholm', 'Ember', 'Falk', 'Greaves', 'Hollis'];
const extraName = (n: number) => `${FIRST[n % FIRST.length]} ${LAST[(n * 3 + 1) % LAST.length]}`;
const name = (id: number) => nameFor(id)?.name ?? extraName(id - 91_000_000);
const SYSTEM = { home: 30004759, jita: 30000142, tama: 30002813 };
const SHIP = {
  ferox: 16227,
  scimitar: 11978,
  sabre: 22456,
  vulture: 22446,
  muninn: 12015,
  basilisk: 11985,
  orca: 28606,
  hulk: 22544,
  porpoise: 42244,
  bustard: 12731,
  vargur: 28665,
  capsule: 670,
};

const fit = (
  shipTypeId: number,
  title: string,
  role: FleetRole,
  wanted: number | null,
  hull: string
): FleetFit => ({
  id: `fit-${shipTypeId}-${role}`,
  name: title,
  shipTypeId,
  role,
  wanted,
  eft: `[${hull}, ${title}]\nDamage Control II\n`,
});

const FEROX_DOCTRINE = [
  fit(SHIP.ferox, 'Ferox Railguns', 'dps', 20, 'Ferox'),
  fit(SHIP.scimitar, 'Scimitar Shield', 'logistics', 4, 'Scimitar'),
  fit(SHIP.sabre, 'Sabre Bubbles', 'tackle', 3, 'Sabre'),
  fit(SHIP.vulture, 'Vulture Links', 'boosts', 1, 'Vulture'),
];
const MINING_FITS = [
  fit(SHIP.hulk, 'Hulk Moon', 'miner', 10, 'Hulk'),
  fit(SHIP.orca, 'Orca Boosts', 'boosts', 1, 'Orca'),
  fit(SHIP.bustard, 'Bustard Haul', 'hauler', 2, 'Bustard'),
];

function crew(count: number, fits: readonly FleetFit[], first: number) {
  return Array.from({ length: count }, (_, i) => {
    const characterId = PILOT(first + i);
    const picked = fits[i % 5 === 1 ? 1 : i % 9 === 2 ? 2 : i % 13 === 3 ? 3 : 0] ?? fits[0]!;
    return { characterId, picked };
  });
}

function signUps(
  count: number,
  fits: readonly FleetFit[],
  first: number,
  at: number
): FleetSignUp[] {
  return crew(count, fits, first).map(({ characterId, picked }, i) => ({
    characterId,
    name: name(characterId),
    role: picked.role,
    shipTypeId: picked.shipTypeId,
    fitId: picked.id,
    eft: picked.eft,
    skills:
      i % 3 === 0
        ? null
        : i % 7 === 4
          ? { missing: [{ skillTypeId: 3334, level: 4 }], canFlyFitIds: [fits[0]!.id] }
          : { missing: [], canFlyFitIds: fits.map((f) => f.id) },
    at: at + i * MINUTE_MS,
    answer: i % 6 === 5 ? 'maybe' : 'coming',
  }));
}

function attendance(
  pilots: { characterId: number; picked: FleetFit }[],
  from: number,
  to: number,
  systemId: number
) {
  return {
    lastReadAt: to,
    gaps: [],
    pilots: pilots.map(({ characterId, picked }, i) => {
      const joined = i % 6 === 2 ? Math.min(to, from + 12 * MINUTE_MS) : from;
      const left = i % 11 === 7 ? from + (to - from) / 2 : to;
      return {
        characterId,
        spans: [{ from: joined, to: left, shipTypeId: picked.shipTypeId, systemId }],
      };
    }),
  };
}

const PRIVATE: FleetAudience = { kind: 'private', id: null, name: '' };
const CORP: FleetAudience = { kind: 'corp', id: String(CORPORATION_ID), name: 'Test Corp' };

export function fleetOps(now: number): FleetOp[] {
  const base = (id: string, patch: Partial<FleetOp>): FleetOp => ({
    id,
    characterId: CHARACTER_ID,
    creatorName: CHARACTER_NAME,
    bossId: CHARACTER_ID,
    bossName: CHARACTER_NAME,
    name: id,
    type: 'combat',
    audience: CORP,
    startsAt: now,
    formUp: '1DQ1-A',
    briefing: '',
    calendarEventId: null,
    fits: FEROX_DOCTRINE,
    takesSignUps: true,
    hasWaitlist: true,
    pilotLimit: 256,
    fleetId: null,
    startedAt: null,
    endedAt: null,
    cancelledAt: null,
    trackStatus: 'off',
    attendance: EMPTY_ATTENDANCE,
    signUps: [],
    waiting: [],
    ...patch,
  });
  const other = { characterId: PILOT(0), creatorName: name(PILOT(0)) };
  const otherBoss = { ...other, bossId: PILOT(0), bossName: name(PILOT(0)) };
  const at = (days: number) => now + days * DAY_MS;

  const past = (n: number, days: number, title: string, size: number, patch = {}) => {
    const from = at(-days);
    const to = from + 94 * MINUTE_MS;
    return base(`past-${n}`, {
      name: title,
      startsAt: from,
      startedAt: from,
      endedAt: to,
      attendance: attendance(crew(size, FEROX_DOCTRINE, n % 7), from, to, SYSTEM.tama),
      signUps: signUps(Math.ceil(size * 0.8), FEROX_DOCTRINE, n % 7, from - DAY_MS),
      ...patch,
    });
  };

  return [
    base('live-home', {
      name: 'Home defence: Ferox roam',
      briefing: 'Form up on the Keepstar. Bring Nanite paste.',
      startsAt: now - 40 * MINUTE_MS,
      startedAt: now - 40 * MINUTE_MS,
      fleetId: FLEET_ID,
      trackStatus: 'tracking',
      attendance: attendance(crew(31, FEROX_DOCTRINE, 0), now - 40 * MINUTE_MS, now, SYSTEM.home),
      signUps: signUps(24, FEROX_DOCTRINE, 2, now - DAY_MS),
      waiting: signUps(3, FEROX_DOCTRINE, 34, now - 5 * MINUTE_MS),
    }),
    base('mine-sunday', {
      name: 'Sunday moon mining',
      type: 'mining',
      audience: { kind: 'community', id: 'night-shift', name: 'Night Shift Miners' },
      startsAt: at(1),
      formUp: 'Perimeter',
      briefing: 'Orca boosts provided.',
      fits: MINING_FITS,
      signUps: signUps(9, MINING_FITS, 5, now - HOUR_MS * 8),
    }),
    base('stratop', {
      ...otherBoss,
      name: 'Alliance stratop: structure timer',
      audience: { kind: 'alliance', id: '99000001', name: 'Test Alliance' },
      startsAt: at(2),
      formUp: 'O-EIMK',
      briefing: 'Maximum numbers. SRP on doctrine only.',
      fits: [
        fit(SHIP.muninn, 'Muninn Fleet', 'dps', 60, 'Muninn'),
        fit(SHIP.basilisk, 'Basilisk Cap Chain', 'logistics', 12, 'Basilisk'),
      ],
      pilotLimit: 40,
      signUps: [
        ...signUps(38, FEROX_DOCTRINE, 3, now - DAY_MS * 2),
        {
          characterId: CHARACTER_ID,
          name: CHARACTER_NAME,
          role: 'dps',
          shipTypeId: SHIP.muninn,
          fitId: `fit-${SHIP.muninn}-dps`,
          eft: null,
          skills: null,
          at: now - HOUR_MS,
          answer: 'coming',
        },
      ],
    }),
    base('incursion', {
      name: 'Open incursion night',
      audience: { kind: 'link', id: null, name: '' },
      startsAt: at(5),
      formUp: 'Sobaseki',
      briefing: 'New pilots welcome. Fit check on the waitlist.',
      fits: [fit(SHIP.vargur, 'Vargur Vanguard', 'dps', 6, 'Vargur')],
      pilotLimit: 10,
      signUps: signUps(5, FEROX_DOCTRINE, 11, now - HOUR_MS * 3),
    }),
    base('not-boss', {
      name: 'Wormhole hauling run',
      type: 'hauling',
      bossId: PILOT(4),
      bossName: name(PILOT(4)),
      startsAt: now - 20 * MINUTE_MS,
      startedAt: now - 20 * MINUTE_MS,
      trackStatus: 'not-boss',
      fits: [fit(SHIP.bustard, 'Bustard Haul', 'hauler', 4, 'Bustard')],
    }),
    base('member-view', {
      ...otherBoss,
      name: 'Kade’s Friday roam',
      startsAt: at(3),
      signUps: signUps(12, FEROX_DOCTRINE, 8, now - HOUR_MS * 20),
    }),
    base('cancelled', {
      name: 'Citadel bash (called off)',
      startsAt: at(4),
      cancelledAt: now - HOUR_MS * 5,
      signUps: signUps(6, FEROX_DOCTRINE, 14, now - DAY_MS),
    }),
    base('private-planned', {
      name: 'Scouting with alts',
      audience: PRIVATE,
      takesSignUps: false,
      hasWaitlist: false,
      fits: [],
      startsAt: at(6),
    }),
    past(1, 2, 'Gate camp, Tama', 7, { audience: PRIVATE, signUps: [], fits: [] }),
    past(2, 5, 'Saturday stratop', 44, otherBoss),
    past(3, 9, 'Home defence: Ferox roam', 27),
    past(4, 16, 'Roam to Curse', 18),
    past(5, 24, 'Moon mining', 12, { type: 'mining', fits: MINING_FITS }),
    past(6, 45, 'Structure timer', 52, otherBoss),
    past(12, 70, 'Whaling night', 16),
  ];
}

export async function seedFleets(page: Page): Promise<void> {
  const ops = fleetOps(Date.now());
  const pilots = [
    { pilotId: PILOT(3), note: 'Great logi anchor. Ask them first.', quietArchived: false },
    { pilotId: PILOT(9), note: 'Awoxed once in 2025, watch them.', quietArchived: false },
  ];
  await page.evaluate(
    async ({ ops, pilots }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(['fleetOps', 'fleetPilots'], 'readwrite');
        for (const op of ops) tx.objectStore('fleetOps').put(op);
        for (const pilot of pilots) tx.objectStore('fleetPilots').put(pilot);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      database.close();
    },
    { ops, pilots }
  );
}

export async function installFleetEsi(page: Page): Promise<void> {
  await page.route(/esi\.evetech\.net\/(latest\/)?universe\/names/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const ids = route.request().postDataJSON() as number[];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(
        ids.map((id) =>
          nameFor(id) ? { id, ...nameFor(id) } : { id, name: name(id), category: 'character' }
        )
      ),
    });
  });
  const started = Date.now() - 40 * MINUTE_MS;
  const roster = crew(31, FEROX_DOCTRINE, 0);
  await page.route(
    /esi\.evetech\.net\/(latest\/)?(characters\/\d+\/fleet|fleets\/\d+\/members)\/?(\?.*)?$/,
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const minute = Math.floor((Date.now() - started) / MINUTE_MS);
      const body = path.includes('/members')
        ? [
            { characterId: CHARACTER_ID, picked: FEROX_DOCTRINE[0]! },
            ...roster,
            ...crew(1 + (minute % 3), FEROX_DOCTRINE, 34),
          ].map(({ characterId, picked }) => ({
            character_id: characterId,
            ship_type_id: picked.shipTypeId,
            solar_system_id: SYSTEM.home,
            join_time: new Date(started).toISOString(),
            role: characterId === CHARACTER_ID ? 'fleet_commander' : 'squad_member',
            takes_fleet_warp: true,
            wing_id: 1,
            squad_id: 1,
          }))
        : {
            fleet_id: FLEET_ID,
            fleet_boss_id: CHARACTER_ID,
            role: 'fleet_commander',
            wing_id: -1,
            squad_id: -1,
          };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(body),
      });
    }
  );
}
