import type { Page } from '@playwright/test';
import { CHARACTER_ID, CHARACTER_NAME, CORPORATION_ID } from '../../../e2e/support/fixtureData';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../src/lib/age';
import { EMPTY_ATTENDANCE } from '../../../src/engine/fleets/attendance';
import type { LossClaim } from '../../../src/engine/fleets/reimbursement';
import { termsOf, type ReimbursementRuleSet } from '../../../src/engine/fleets/settings';
import type {
  FleetAudience,
  FleetFit,
  FleetOp,
  FleetOpPayout,
  FleetRole,
  FleetSignUp,
} from '../../../src/engine/fleets/types';
import { nameFor } from './socialEsi';
import { DOCTRINE_EFT, OFF_DOCTRINE, PARTIAL_EFT } from './fleetFitSamples';

export const seededOpId = (n: number) => `f1ee7000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const SEEDED_OP = {
  live: seededOpId(101),
  sunday: seededOpId(102),
  stratop: seededOpId(103),
  incursion: seededOpId(104),
  notBoss: seededOpId(105),
  memberView: seededOpId(106),
  privatePlanned: seededOpId(107),
};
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
  eft: DOCTRINE_EFT[title] ?? `[${hull}, ${title}]\nDamage Control II\n`,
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
    ...broughtShip(picked, i),
  }));
}

function broughtShip(picked: FleetFit, i: number): Partial<FleetSignUp> {
  const partial = PARTIAL_EFT[picked.name];
  if (partial && (i % 8 === 0 || i % 8 === 1)) return { eft: partial };
  if (i % 11 === 6) return { ...OFF_DOCTRINE, fitId: null };
  return {};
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

export const SEEDED_PAYOUT_SHARE_ISK = 42_500_000;
export const SEEDED_PAYOUT_WALLET_PILOTS = [PILOT(4), PILOT(6)];

function seededPayout(createdAt: number): FleetOpPayout {
  const pilots = [3, 4, 5, 6, 7, 8].map(PILOT);
  return {
    id: 'payout-past-3',
    name: 'Home defence loot',
    communityId: null,
    createdAt,
    totalIsk: 300_000_000,
    shares: [
      {
        characterId: CHARACTER_ID,
        pilotName: CHARACTER_NAME,
        isk: SEEDED_PAYOUT_SHARE_ISK,
        paid: true,
      },
      ...pilots.map((characterId) => ({
        characterId,
        pilotName: name(characterId),
        isk: SEEDED_PAYOUT_SHARE_ISK,
        paid: false,
      })),
    ],
  };
}

const RULE_SETS: ReimbursementRuleSet[] = [
  {
    id: 'seed-roam',
    name: 'Standard roam',
    percentage: 50,
    maxIsk: 150_000_000,
    windowDays: 7,
    overrides: [
      { scope: 'class', id: 832, name: 'Logistics', kind: 'percent', value: 100 },
      { scope: 'hull', id: SHIP.sabre, name: 'Sabre', kind: 'fixed', value: 80_000_000 },
    ],
  },
  {
    id: 'seed-full',
    name: 'Full cover',
    percentage: 100,
    maxIsk: null,
    windowDays: 14,
    overrides: [],
  },
];
const TERMS = termsOf(RULE_SETS[0]!);
const CLASS = { ferox: 419, scimitar: 832, muninn: 358, sabre: 541, vulture: 540 };

function lossClaim(
  killmailId: number,
  characterId: number,
  killedAt: number,
  patch: Partial<LossClaim> = {}
): LossClaim {
  return {
    characterId,
    name: characterId === CHARACTER_ID ? CHARACTER_NAME : name(characterId),
    killmailId,
    killmailHash: 'a'.repeat(40),
    killedAt,
    shipTypeId: SHIP.ferox,
    classId: CLASS.ferox,
    valueIsk: 92_000_000,
    filedAt: killedAt + HOUR_MS,
    state: 'pending',
    amountIsk: null,
    reason: null,
    decidedAt: null,
    paidAt: null,
    ...patch,
  };
}

const decided = (at: number, patch: Partial<LossClaim>): Partial<LossClaim> => ({
  decidedAt: at,
  ...patch,
});

function reimbursedOps(
  now: number,
  past: (n: number, days: number, title: string, size: number, patch?: Partial<FleetOp>) => FleetOp,
  otherBoss: Partial<FleetOp>
): FleetOp[] {
  const mineAt = now - 3 * DAY_MS;
  const theirsAt = now - 4 * DAY_MS;
  const mine = past(13, 3, 'Night Shift lowsec roam', 14, {
    audience: { kind: 'community', id: 'night-shift', name: 'Night Shift Miners' },
    reimbursement: TERMS,
    claims: [
      lossClaim(130_000_001, PILOT(6), mineAt + 20 * MINUTE_MS),
      lossClaim(
        130_000_002,
        PILOT(7),
        mineAt + 25 * MINUTE_MS,
        decided(mineAt + 3 * HOUR_MS, {
          shipTypeId: SHIP.scimitar,
          classId: CLASS.scimitar,
          valueIsk: 210_000_000,
          state: 'approved',
          amountIsk: 150_000_000,
        })
      ),
      lossClaim(
        130_000_003,
        PILOT(8),
        mineAt + 30 * MINUTE_MS,
        decided(mineAt + 3 * HOUR_MS, {
          shipTypeId: SHIP.sabre,
          classId: CLASS.sabre,
          state: 'paid',
          amountIsk: 80_000_000,
          paidAt: mineAt + 4 * HOUR_MS,
        })
      ),
      lossClaim(
        130_000_004,
        PILOT(9),
        mineAt + 35 * MINUTE_MS,
        decided(mineAt + 3 * HOUR_MS, {
          shipTypeId: SHIP.vulture,
          classId: CLASS.vulture,
          state: 'rejected',
          reason: 'Fit had no tank. Ask before bringing your own.',
        })
      ),
      lossClaim(130_000_005, PILOT(10), mineAt + 40 * MINUTE_MS, {
        shipTypeId: SHIP.muninn,
        classId: CLASS.muninn,
        valueIsk: 260_000_000,
      }),
      lossClaim(130_000_006, PILOT(70), mineAt + 55 * MINUTE_MS),
    ],
    attendance: {
      ...attendance(crew(14, FEROX_DOCTRINE, 6), mineAt, mineAt + 94 * MINUTE_MS, SYSTEM.tama),
      gaps: [{ from: mineAt + 50 * MINUTE_MS, to: mineAt + 62 * MINUTE_MS }],
    },
  });
  const theirs = past(14, 4, 'Public incursion night, last week', 10, {
    ...otherBoss,
    audience: { kind: 'link', id: null, name: '' },
    reimbursement: TERMS,
    claims: [
      lossClaim(
        130_000_011,
        CHARACTER_ID,
        theirsAt + 20 * MINUTE_MS,
        decided(theirsAt + 3 * HOUR_MS, { state: 'approved', amountIsk: 46_000_000 })
      ),
      lossClaim(
        130_000_012,
        CHARACTER_ID,
        theirsAt + 50 * MINUTE_MS,
        decided(theirsAt + 3 * HOUR_MS, {
          state: 'rejected',
          reason: 'That one was after we stood down.',
        })
      ),
    ],
  });
  const me = { characterId: CHARACTER_ID, picked: FEROX_DOCTRINE[0]! };
  return [
    mine,
    {
      ...theirs,
      attendance: attendance(
        [me, ...crew(10, FEROX_DOCTRINE, 0)],
        theirsAt,
        theirsAt + 94 * MINUTE_MS,
        SYSTEM.tama
      ),
    },
  ];
}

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
    return base(seededOpId(n), {
      name: title,
      startsAt: from,
      startedAt: from,
      endedAt: to,
      attendance: attendance(crew(size, FEROX_DOCTRINE, n % 7), from, to, SYSTEM.tama),
      signUps: [
        ...signUps(Math.ceil(size * 0.8), FEROX_DOCTRINE, n % 7, from - DAY_MS),
        ...signUps(6, FEROX_DOCTRINE, 70, from - HOUR_MS),
      ],
      waiting: signUps(3, FEROX_DOCTRINE, 80, from + 5 * MINUTE_MS),
      ...patch,
    });
  };

  return [
    base(SEEDED_OP.live, {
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
    base(SEEDED_OP.sunday, {
      name: 'Sunday moon mining',
      type: 'mining',
      audience: { kind: 'community', id: 'night-shift', name: 'Night Shift Miners' },
      startsAt: at(1),
      formUp: 'Perimeter',
      briefing: 'Orca boosts provided.',
      fits: MINING_FITS,
      signUps: signUps(9, MINING_FITS, 5, now - HOUR_MS * 8),
    }),
    base(SEEDED_OP.stratop, {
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
    base(SEEDED_OP.incursion, {
      name: 'Open incursion night',
      audience: { kind: 'link', id: null, name: '' },
      startsAt: at(5),
      formUp: 'Sobaseki',
      briefing: 'New pilots welcome. Fit check on the waitlist.',
      reimbursement: TERMS,
      fits: [fit(SHIP.vargur, 'Vargur Vanguard', 'dps', 6, 'Vargur')],
      pilotLimit: 10,
      signUps: signUps(5, FEROX_DOCTRINE, 11, now - HOUR_MS * 3),
    }),
    base(SEEDED_OP.notBoss, {
      name: 'Wormhole hauling run',
      type: 'hauling',
      bossId: PILOT(4),
      bossName: name(PILOT(4)),
      startsAt: now - 20 * MINUTE_MS,
      startedAt: now - 20 * MINUTE_MS,
      trackStatus: 'not-boss',
      fits: [fit(SHIP.bustard, 'Bustard Haul', 'hauler', 4, 'Bustard')],
    }),
    base(SEEDED_OP.memberView, {
      ...otherBoss,
      name: 'Kade’s Friday roam',
      startsAt: at(3),
      signUps: signUps(12, FEROX_DOCTRINE, 8, now - HOUR_MS * 20),
    }),
    base(SEEDED_OP.privatePlanned, {
      name: 'Scouting with alts',
      audience: PRIVATE,
      takesSignUps: false,
      hasWaitlist: false,
      fits: [],
      startsAt: at(6),
    }),
    past(1, 2, 'Gate camp, Tama', 7, {
      audience: PRIVATE,
      signUps: [],
      waiting: [],
      fits: [],
    }),
    past(2, 5, 'Saturday stratop', 44, otherBoss),
    past(3, 9, 'Home defence: Ferox roam', 27, {
      payouts: [seededPayout(at(-9) + 2 * HOUR_MS)],
    }),
    past(4, 16, 'Roam to Curse', 18),
    past(5, 24, 'Moon mining', 12, { type: 'mining', fits: MINING_FITS }),
    past(6, 45, 'Structure timer', 52, otherBoss),
    past(12, 70, 'Whaling night', 16),
    ...reimbursedOps(now, past, otherBoss),
  ];
}

export async function seedFleets(page: Page): Promise<void> {
  const ops = fleetOps(Date.now());
  const pilots = [
    { pilotId: PILOT(3), note: 'Great logi anchor. Ask them first.', quietArchived: false },
    { pilotId: PILOT(9), note: 'Awoxed once in 2025, watch them.', quietArchived: false },
  ];
  const reimbursement = {
    key: 'sync.fleetReimbursement',
    value: { sets: RULE_SETS, lastId: RULE_SETS[0]!.id },
  };
  await page.evaluate(
    async ({ ops, pilots, reimbursement }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(['fleetOps', 'fleetPilots', 'settings'], 'readwrite');
        tx.objectStore('settings').put(reimbursement);
        for (const op of ops) tx.objectStore('fleetOps').put(op);
        for (const pilot of pilots) tx.objectStore('fleetPilots').put(pilot);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      database.close();
    },
    { ops, pilots, reimbursement }
  );
}

const MODULE_IDS: Record<string, number> = {
  '1MN Afterburner II': 438,
  'Damage Control II': 2048,
  'Multispectrum Shield Hardener II': 2281,
  '250mm Railgun II': 3082,
  'Large Remote Shield Booster II': 3608,
  'Medium Shield Extender II': 3831,
  'Large Shield Extender II': 3841,
  'Magnetic Field Stabilizer II': 10190,
  '10MN Afterburner II': 12058,
  'Interdiction Sphere Launcher I': 22782,
  'Medium Core Defense Field Extender I': 31790,
  'Shield Command Burst II': 43555,
};
const RACK_FLAGS = [11, 19, 27, 92];

function wreckItems(shipTypeId: number) {
  const eft = FEROX_DOCTRINE.find((f) => f.shipTypeId === shipTypeId)?.eft ?? '';
  return eft.split('\n\n').flatMap((block, rack) =>
    block
      .split('\n')
      .filter((line) => MODULE_IDS[line] !== undefined)
      .map((line, slot) => ({
        item_type_id: MODULE_IDS[line],
        flag: (RACK_FLAGS[rack] ?? 5) + slot,
        quantity_destroyed: 1,
        singleton: 0,
      }))
  );
}

async function installFleetKillmails(page: Page, claims: LossClaim[]): Promise<void> {
  await page.route(/esi\.evetech\.net\/(latest\/)?killmails\/1300\d+\//, async (route) => {
    const id = Number(/killmails\/(\d+)\//.exec(route.request().url())![1]);
    const claim = claims.find((c) => c.killmailId === id) ?? claims[0]!;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        killmail_id: id,
        killmail_time: new Date(claim.killedAt).toISOString(),
        solar_system_id: SYSTEM.tama,
        victim: {
          character_id: claim.characterId,
          corporation_id: CORPORATION_ID,
          ship_type_id: claim.shipTypeId,
          damage_taken: 9000,
          items: wreckItems(claim.shipTypeId),
        },
        attackers: [
          { final_blow: true, damage_done: 9000, security_status: -5, ship_type_id: 587 },
        ],
      }),
    });
  });
}

async function installFleetClaimFiling(page: Page, claims: LossClaim[]): Promise<void> {
  let filed = 0;
  await page.route('**/fleetCall', async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') return route.fallback();
    const body = request.postDataJSON() as { data?: { action?: string; data?: { opId: string } } };
    const action = body.data?.action;
    if (action !== 'fileFleetClaimCallable' && action !== 'addFleetClaimCallable') {
      return route.fallback();
    }
    filed += 1;
    const op = fleetOps(Date.now()).find((entry) => entry.id === body.data?.data?.opId);
    const added = action === 'addFleetClaimCallable';
    const claim = lossClaim(
      130_000_100 + filed,
      added ? PILOT(60) : CHARACTER_ID,
      (op?.startedAt ?? Date.now()) + 30 * MINUTE_MS,
      { filedAt: Date.now(), ...(added ? { addedByCreator: true } : {}) }
    );
    claims.push(claim);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ result: claim }),
    });
  });
}

export async function installFleetServerTracking(
  page: Page,
  state: { until: number | null } = { until: null }
): Promise<void> {
  await page.route('**/fleetCall', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'POST, OPTIONS',
        },
      });
    }
    if (request.method() !== 'POST') return route.fallback();
    const action = (request.postDataJSON() as { data?: { action?: string } }).data?.action;
    if (
      action !== 'startFleetTrackingCallable' &&
      action !== 'stopFleetTrackingCallable' &&
      action !== 'getFleetTrackingCallable'
    ) {
      return route.fallback();
    }
    if (action === 'startFleetTrackingCallable')
      state.until = Date.now() + 12 * HOUR_MS - MINUTE_MS;
    if (action === 'stopFleetTrackingCallable') state.until = null;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ result: { until: state.until } }),
    });
  });
}

export async function installRecentLosses(page: Page): Promise<void> {
  const now = Date.now();
  const losses = [
    { id: 130_000_901, at: now - 12 * MINUTE_MS, ship: SHIP.ferox },
    { id: 130_000_902, at: now - 31 * MINUTE_MS, ship: SHIP.scimitar },
    { id: 130_000_903, at: now - 20 * HOUR_MS, ship: SHIP.ferox },
  ];
  await page.route(
    /esi\.evetech\.net\/(latest\/)?characters\/\d+\/killmails\/recent/,
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(
          losses.map((l) => ({ killmail_id: l.id, killmail_hash: 'c'.repeat(40) }))
        ),
      });
    }
  );
  await page.route(/esi\.evetech\.net\/(latest\/)?killmails\/13000090\d\//, async (route) => {
    const id = Number(/killmails\/(\d+)\//.exec(route.request().url())![1]);
    const loss = losses.find((l) => l.id === id)!;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        killmail_id: id,
        killmail_time: new Date(loss.at).toISOString(),
        solar_system_id: SYSTEM.tama,
        victim: {
          character_id: CHARACTER_ID,
          corporation_id: CORPORATION_ID,
          ship_type_id: loss.ship,
          damage_taken: 9000,
          items: [],
        },
        attackers: [
          { final_blow: true, damage_done: 9000, security_status: -5, ship_type_id: 587 },
        ],
      }),
    });
  });
}

export async function installFleetEsi(
  page: Page,
  shipMap: Record<number, number> = {}
): Promise<void> {
  const claims = fleetOps(Date.now()).flatMap((op) => op.claims ?? []);
  await installFleetClaimFiling(page, claims);
  await installFleetKillmails(page, claims);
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
            ship_type_id: shipMap[picked.shipTypeId] ?? picked.shipTypeId,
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
