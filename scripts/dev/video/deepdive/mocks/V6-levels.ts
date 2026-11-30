/**
 * V6's mid-career skill sheet for Arden: most groups at III or IV, a handful at V, the Gila not
 * flyable yet (no Gallente Destroyer, so no Gallente Cruiser) and its mastery tier III a few levels
 * short. Prerequisites are kept consistent, so ESI would never report an impossible sheet.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SKILLS } from '../skills';

const MASTERIES = JSON.parse(
  readFileSync(join(process.cwd(), 'public/data/masteries.json'), 'utf8')
) as Record<string, { skillTypeID: number; level: number }[][]>;

const GILA = 17715;

const GROUP_LEVEL: Record<string, number> = {
  Armor: 4,
  'Corporation Management': 4,
  Drones: 4,
  'Electronic Systems': 4,
  Engineering: 4,
  'Fleet Support': 4,
  Gunnery: 4,
  Missiles: 4,
  Navigation: 4,
  'Neural Enhancement': 4,
  'Planet Management': 3,
  Production: 4,
  'Resource Processing': 4,
  Rigging: 3,
  Scanning: 4,
  Science: 3,
  Sequencing: 3,
  Shields: 4,
  Social: 4,
  'Spaceship Command': 4,
  'Structure Management': 2,
  Subsystems: 0,
  Targeting: 4,
  Trade: 4,
};

const SKILL_LEVEL: Record<string, number> = {
  'Spaceship Command': 5,
  Drones: 5,
  'Power Grid Management': 5,
  'CPU Management': 5,
  'Shield Operation': 5,
  'Capacitor Management': 5,
  'Capacitor Systems Operation': 5,
  Mechanics: 5,
  'Target Management': 5,
  Navigation: 5,
  'Light Drone Operation': 5,
  'Medium Drone Operation': 5,
  'Drone Interfacing': 5,
  'Heavy Missiles': 5,
  'Light Missiles': 5,
  'Caldari Frigate': 4,
  'Caldari Destroyer': 4,
  'Caldari Cruiser': 4,
  'Caldari Battlecruiser': 4,
  'Gallente Frigate': 4,
  'Minmatar Frigate': 4,
  'Amarr Frigate': 4,
  'Minmatar Cruiser': 4,
  'Gallente Cruiser': 0,
  'Gallente Destroyer': 0,
  'Advanced Weapon Upgrades': 0,
  'Mining Barge': 3,
  Exhumers: 2,
  'Capital Ship Construction': 2,
  'Jump Drive Operation': 3,
  'Jump Fuel Conservation': 0,
  'Jump Freighters': 0,
  'Capital Industrial Ships': 0,
  'Surgical Strike': 3,
  'Rapid Firing': 4,
  'Small Precursor Weapon': 3,
  'Medium Precursor Weapon': 3,
  'Large Precursor Weapon': 3,
  'Advanced Spaceship Command': 3,
  'Capital Repair Systems': 3,
  'Capital Capacitor Emission Systems': 3,
  'Capital Remote Armor Repair Systems': 3,
  'Capital Shield Emission Systems': 3,
  Fighters: 3,
  'Fighter Hangar Management': 3,
  'Light Fighters': 3,
  'Support Fighters': 3,
  'Heavy Fighters': 3,
  'Breacher Pod Clone Longevity': 1,
  'Micro Jump Drive Operation': 3,
  'Vorton Power Amplification': 1,
  'Vorton Arc Guidance': 1,
  'Vorton Projector Operation': 3,
  'Small Vorton Projector': 2,
  'Medium Vorton Projector': 1,
  'Vorton Arc Extension': 1,
};

const SPECIALIZATION = /Specialization$|^(Large|Medium|Small) (Hybrid|Projectile|Energy) Turret$|^(Auto-Targeting|Defender) Missiles$|Tactical Destroyer$|Hauler$/;

const TOP_UP = new Set(['Engineering', 'Electronic Systems', 'Navigation', 'Shields', 'Targeting', 'Drones', 'Missiles', 'Armor', 'Trade']);

const CAPS: Record<string, number> = {
  'Missile Launcher Operation': 4,
  'Weapon Upgrades': 4,
  'Missile Projection': 3,
  'Drone Durability': 3,
  'Advanced Weapon Upgrades': 0,
  'Gallente Destroyer': 0,
  'Gallente Cruiser': 0,
};

const NEVER = /Capital|XL |Titan|Dreadnought|Carrier|Supercarrier|Freighter|Jump |Black Ops|Marauder|Doomsday|Fighters|Wing Command|Precursor|Vorton|Disintegrator|Advanced Spaceship Command|Empire Control|Logistics Cruisers|Command Ships|Strategic|Force Auxiliary|Lancer|Advanced Infomorph|Capital|Superweapon|Industrial Command|Mining Foreman|Wholesale/;

export interface V6Sheet {
  levels: Map<number, number>;
  byName: Map<string, (typeof SKILLS)[number]>;
}

function build(): V6Sheet {
  const byName = new Map(SKILLS.map((skill) => [skill.name, skill]));
  const byId = new Map(SKILLS.map((skill) => [skill.typeID, skill]));
  const levels = new Map<number, number>();
  const prereqs = JSON.parse(
    readFileSync(join(process.cwd(), 'public/data/skills.json'), 'utf8')
  ) as { typeID: number; prereqs: { skillTypeID: number; level: number }[] }[];
  const prereqOf = new Map(prereqs.map((row) => [row.typeID, row.prereqs]));
  for (const skill of SKILLS) {
    let level = GROUP_LEVEL[skill.groupName] ?? 3;
    if (SPECIALIZATION.test(skill.name) && skill.groupName !== 'Fleet Support') level = 3;
    if (level === 4 && skill.rank <= 2 && TOP_UP.has(skill.groupName)) level = 5;
    if (NEVER.test(skill.name) || skill.rank >= 7) level = 0;
    if (skill.name in SKILL_LEVEL) level = SKILL_LEVEL[skill.name]!;
    levels.set(skill.typeID, level);
  }
  const tierThree = MASTERIES[String(GILA)]![2]!;
  for (const need of tierThree) {
    const skill = byId.get(need.skillTypeID);
    if (!skill) continue;
    const cap = CAPS[skill.name];
    const want = cap === undefined ? need.level : Math.min(need.level, cap);
    if ((levels.get(skill.typeID) ?? 0) < want) levels.set(skill.typeID, want);
  }
  for (const [name, cap] of Object.entries(CAPS)) {
    const skill = byName.get(name);
    if (skill && (levels.get(skill.typeID) ?? 0) > cap) levels.set(skill.typeID, cap);
  }
  const dead = new Set<number>();
  const capOf = (typeID: number): number | undefined => {
    const skill = byId.get(typeID);
    if (!skill) return undefined;
    if (dead.has(typeID)) return 0;
    if (skill.name in SKILL_LEVEL) return CAPS[skill.name];
    if (NEVER.test(skill.name) || skill.rank >= 7) return 0;
    return CAPS[skill.name];
  };
  for (let pass = 0; pass < 30; pass += 1) {
    let changed = false;
    for (const skill of SKILLS) {
      const level = levels.get(skill.typeID) ?? 0;
      if (level === 0) continue;
      for (const need of prereqOf.get(skill.typeID) ?? []) {
        const cap = capOf(need.skillTypeID);
        if (cap !== undefined && cap < need.level) {
          levels.set(skill.typeID, 0);
          dead.add(skill.typeID);
          changed = true;
          break;
        }
        if ((levels.get(need.skillTypeID) ?? 0) < need.level) {
          levels.set(need.skillTypeID, need.level);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  return { levels, byName };
}

export const V6_SHEET = build();
