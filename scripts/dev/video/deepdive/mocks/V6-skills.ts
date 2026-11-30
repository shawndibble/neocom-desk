/**
 * V6 (Skills video): Arden's skills story, replacing the shared world's for this video only.
 * Registered through openWorld's `before` (see `openV6`), so it touches nothing outside this capture.
 *
 * - Sheet: mid-career, about 68M SP (V6-levels.ts). Gallente Cruiser is not trained, so the Gila is
 *   not flyable; its mastery tier III is missing a handful of levels; the Jump Drive certificate is
 *   three skill levels from Standard.
 * - Live queue: 69 skills, about 8 months, an order a remap and a reorder both improve.
 * - Attributes: base 24/22/17/19/17 (99 points) + Ocular Filter/Neural Boost Basic (+3 PER, +3 WIL)
 *   + a +10 cerebral accelerator on all five. The planner backs the implants out, sees 149 points,
 *   derives a 10-point accelerator and shows "+10 detected · set time left".
 * - One bonus remap and the yearly remap ready.
 * - A jump clone in Jita with the +4 attribute set.
 * - A saved plan "Gila: fly it" in Dexie, entries dated after the live queue.
 */
import type { Page } from '@playwright/test';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../../src/lib/age';
import { ARDEN } from '../cast';
import { BASE_PRICE } from '../catalog';
import { STATIONS } from '../cast';
import { openWorld, type WorldOptions } from '../world';
import { SKILLS } from '../skills';
import { V6_SHEET } from './V6-levels';

const SP_AT = [0, 250, 1415, 8000, 45255, 256000];
const byName = new Map(SKILLS.map((skill) => [skill.name, skill]));
const skillNamed = (name: string) => {
  const skill = byName.get(name);
  if (!skill) throw new Error(`V6: unknown skill ${name}`);
  return skill;
};

export const V6_BASE = { intelligence: 24, memory: 22, perception: 17, willpower: 19, charisma: 17 };
export const V6_IMPLANT_BONUS = { intelligence: 0, memory: 0, perception: 3, willpower: 3, charisma: 0 };
export const V6_ACCELERATOR = 10;
export const V6_ACTIVE_IMPLANTS = [9899, 9942];
export const V6_JUMP_CLONE_IMPLANTS = [10216, 10212, 10208, 10221, 10225];

const REPORTED = {
  intelligence: V6_BASE.intelligence + V6_IMPLANT_BONUS.intelligence + V6_ACCELERATOR,
  memory: V6_BASE.memory + V6_IMPLANT_BONUS.memory + V6_ACCELERATOR,
  perception: V6_BASE.perception + V6_IMPLANT_BONUS.perception + V6_ACCELERATOR,
  willpower: V6_BASE.willpower + V6_IMPLANT_BONUS.willpower + V6_ACCELERATOR,
  charisma: V6_BASE.charisma + V6_IMPLANT_BONUS.charisma + V6_ACCELERATOR,
};

export const V6_QUEUE_SPEC: [string, number][] = [
  ['Launcher Rigging', 4],
  ['Exhumers', 3],
  ['Anchoring', 3],
  ['Remote Sensing', 4],
  ['Mutagenic Stabilization', 4],
  ['Structure Electronic Systems', 3],
  ['Structure Missile Systems', 3],
  ['Structure Engineering Systems', 3],
  ['Gallente Starship Engineering', 4],
  ['Astronautic Engineering', 4],
  ['Sleeper Technology', 4],
  ['Quantum Physics', 4],
  ['Molecular Engineering', 4],
  ['Propulsion Subsystem Technology', 4],
  ['Core Subsystem Technology', 4],
  ['Armor Rigging', 4],
  ['Scientific Networking', 4],
  ['Energy Weapon Rigging', 4],
  ['Electromagnetic Physics', 4],
  ['Electronic Engineering', 4],
  ['Plasma Physics', 4],
  ['Electronic Superiority Rigging', 4],
  ['Shield Rigging', 4],
  ['Small Beam Laser Specialization', 4],
  ['Amarr Hauler', 4],
  ['Light Missile Specialization', 4],
  ['Medium Beam Laser Specialization', 4],
  ['Nuclear Physics', 4],
  ['Sleeper Encryption Methods', 4],
  ['Caldari Encryption Methods', 4],
  ['Advanced Planetology', 4],
  ['Upwell Starship Engineering', 4],
  ['Triglavian Quantum Engineering', 4],
  ['Takmahl Technology', 4],
  ['Astronautics Rigging', 4],
  ['Amarr Starship Engineering', 4],
  ['Talocan Technology', 4],
  ['Hybrid Weapon Rigging', 4],
  ['Rocket Science', 4],
  ['Caldari Starship Engineering', 4],
  ['Defensive Subsystem Technology', 4],
  ['Medium Pulse Laser Specialization', 4],
  ['Upwell Hauler', 4],
  ['Minmatar Hauler', 4],
  ['Infomorph Synchronizing', 5],
  ['Security Connections', 5],
  ['Minmatar Drone Specialization', 4],
  ['Gallente Encryption Methods', 4],
  ['Projectile Weapon Rigging', 4],
  ['Laser Physics', 4],
  ['Mechanical Engineering', 4],
  ['Minmatar Encryption Methods', 4],
  ['Upwell Encryption Methods', 4],
  ['Synchronization Rigging', 4],
  ['Triglavian Encryption Methods', 4],
  ['Amarr Encryption Methods', 4],
  ['Offensive Subsystem Technology', 4],
  ['Yan Jung Technology', 4],
  ['Drones Rigging', 4],
  ['Minmatar Starship Engineering', 4],
  ['Hydromagnetic Physics', 5],
  ['Graviton Physics', 5],
  ['Advanced Small Ship Construction', 5],
];

export const V6_EXTRA_SPEC: [string, number][] = [
  ['Defender Missiles', 4],
  ['Small Railgun Specialization', 4],
  ['Caldari Tactical Destroyer', 4],
];

let extraQueued = false;
const anchor = { startedAt: Date.now() };

const FIRST_FINISHES_IN_MS = 19 * HOUR_MS;

function rate(skill: (typeof SKILLS)[number]): number {
  const base = V6_BASE as Record<string, number>;
  const bonus = V6_IMPLANT_BONUS as Record<string, number>;
  return (
    base[skill.primaryAttr]! +
    bonus[skill.primaryAttr]! +
    (base[skill.secondaryAttr]! + bonus[skill.secondaryAttr]!) / 2
  );
}

export function v6Skills() {
  const skills = SKILLS.map((skill) => {
    const level = V6_SHEET.levels.get(skill.typeID) ?? 0;
    return {
      skill_id: skill.typeID,
      trained_skill_level: level,
      active_skill_level: level,
      skillpoints_in_skill: Math.round(SP_AT[level]! * skill.rank),
    };
  }).filter((entry) => entry.trained_skill_level > 0);
  const total = skills.reduce((sum, entry) => sum + entry.skillpoints_in_skill, 0);
  return { skills, total_sp: total, unallocated_sp: 0 };
}

export function v6Queue(extra: boolean = extraQueued) {
  const spec = extra ? [...V6_QUEUE_SPEC, ...V6_EXTRA_SPEC] : V6_QUEUE_SPEC;
  const first = skillNamed(spec[0]![0]);
  const firstMinutes = ((SP_AT[spec[0]![1]]! - SP_AT[spec[0]![1] - 1]!) * first.rank) / rate(first);
  let cursor = anchor.startedAt + FIRST_FINISHES_IN_MS - firstMinutes * MINUTE_MS;
  return spec.map(([name, to], index) => {
    const skill = skillNamed(name);
    const trained = V6_SHEET.levels.get(skill.typeID) ?? 0;
    if (trained !== to - 1) throw new Error(`V6: ${name} trained ${trained}, queued to ${to}`);
    const start = SP_AT[to - 1]! * skill.rank;
    const end = SP_AT[to]! * skill.rank;
    const duration = ((end - start) / rate(skill)) * MINUTE_MS;
    const row = {
      queue_position: index,
      skill_id: skill.typeID,
      finished_level: to,
      start_date: new Date(cursor).toISOString(),
      finish_date: new Date(cursor + duration).toISOString(),
      level_start_sp: start,
      level_end_sp: end,
      training_start_sp: start,
    };
    cursor += duration;
    return row;
  });
}

export function v6Attributes() {
  return {
    ...REPORTED,
    bonus_remaps: 1,
    last_remap_date: new Date(Date.now() - 410 * DAY_MS).toISOString(),
  };
}

export function v6Clones() {
  return {
    home_location: { location_id: STATIONS.nourvukaiken, location_type: 'station' },
    jump_clones: [
      {
        jump_clone_id: 70_011,
        location_id: STATIONS.jita,
        location_type: 'station',
        implants: V6_JUMP_CLONE_IMPLANTS,
      },
    ],
    last_clone_jump_date: new Date(Date.now() - 19 * DAY_MS).toISOString(),
    last_station_change_date: new Date(Date.now() - 140 * DAY_MS).toISOString(),
  };
}

export const V6_UNOWNED_BOOKS = [
  'Gallente Destroyer',
  'Gallente Cruiser',
  'Advanced Weapon Upgrades',
] as const;

const BOOK_PRICE: Record<string, number> = {
  'Gallente Destroyer': 118_000,
  'Gallente Cruiser': 1_240_000,
  'Advanced Weapon Upgrades': 1_450_000,
};

export function priceV6Books(): void {
  for (const name of V6_UNOWNED_BOOKS) BASE_PRICE[skillNamed(name).typeID] = BOOK_PRICE[name]!;
}

export async function installV6(page: Page): Promise<void> {
  priceV6Books();
  anchor.startedAt = Date.now();
  const serve = (path: string, body: () => unknown) =>
    page.route(
      new RegExp(`^https://esi\\.evetech\\.net/(?:[^/]+/)?characters/${ARDEN.id}/${path}/?(?:\\?.*)?$`),
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify(body()),
        });
      }
    );
  await serve('skills', v6Skills);
  await serve('skillqueue', () => v6Queue());
  await serve('attributes', v6Attributes);
  await serve('implants', () => V6_ACTIVE_IMPLANTS);
  await serve('clones', v6Clones);
}

/**
 * The "replace from queue" beat: three skills are appended to the in-game queue. The app serves a cached
 * queue until it expires, so this also drops Arden's cached `skillqueue` rows; the next Import > From skill
 * queue (or page load) fetches the longer queue.
 */
export async function addQueueEntries(page?: Page): Promise<void> {
  extraQueued = true;
  if (!page) return;
  await page.evaluate(async (characterId) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const store of ['esiCache', 'esiCacheMeta']) {
      if (!database.objectStoreNames.contains(store)) continue;
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(store, 'readwrite');
        tx.objectStore(store).delete([characterId, 'skillqueue']);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
    database.close();
  }, ARDEN.id);
}

export function resetQueueEntries(): void {
  extraQueued = false;
}

export const V6_SETTINGS: readonly { key: string; value: unknown }[] = [];

const GILA_PLAN_ENTRIES: [string, number][] = [
  ['Gallente Destroyer', 3],
  ['Gallente Cruiser', 2],
  ['Missile Launcher Operation', 5],
  ['Weapon Upgrades', 5],
  ['Advanced Weapon Upgrades', 1],
  ['Missile Projection', 4],
  ['Drone Durability', 4],
];

export const V6_GILA_PLAN = {
  id: 'v6-gila-fly-it',
  characterId: ARDEN.id,
  name: 'Gila: fly it',
  entries: GILA_PLAN_ENTRIES.map(([name, targetLevel]) => ({ skillTypeID: skillNamed(name).typeID, targetLevel })),
  remapCount: 0,
  updatedAt: Date.now() - 2 * DAY_MS,
};

/** Writes the saved plans into Dexie's `skillPlans` through a raw IndexedDB handle, then reloads `path`. */
export async function seedV6Plans(page: Page, path: string): Promise<void> {
  await page.evaluate(async (plan) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('skillPlans', 'readwrite');
      tx.objectStore('skillPlans').put(plan);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, { ...V6_GILA_PLAN, updatedAt: Date.now() - 2 * DAY_MS });
  await page.goto(path);
}

/** openWorld for the Skills video: Arden's V6 sheet, queue, attributes and clones, plus the seeded "Gila: fly it" plan. */
export async function openV6(page: Page, path: string, options: WorldOptions = {}): Promise<void> {
  resetQueueEntries();
  await openWorld(page, path, {
    ...options,
    warm: options.warm ?? false,
    settings: [...V6_SETTINGS, ...(options.settings ?? [])],
    before: async (p) => {
      await installV6(p);
      await options.before?.(p);
    },
  });
  await seedV6Plans(page, path);
}
