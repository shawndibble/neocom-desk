/**
 * V11 (Communities): the Cold Harbor Circle. Every name is invented. Arden Kessil and Halcyon Forge Industries come
 * from the shared deep-dive world; the other four Members, two corporations and the pilot who is not a Member live here.
 */
import { readFileSync } from 'node:fs';
import { ARDEN, CORPORATION } from '../cast';
import { encodeFittingShare, type FittingShareInput } from '../../../../../src/engine/fittings/fittingShare';

const data = <T>(file: string): T =>
  JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));
const TYPES = data<Record<string, { name: string; groupID: number }>>('types.json');
const TYPE_BY_NAME = new Map(Object.entries(TYPES).map(([id, row]) => [row.name, Number(id)]));
const SKILLS = data<{ typeID: number; name: string }[]>('skills.json');
const SKILL_BY_NAME = new Map(SKILLS.map((skill) => [skill.name, skill.typeID]));

export const typeId = (name: string): number => {
  const id = TYPE_BY_NAME.get(name);
  if (id === undefined) throw new Error(`V11: unknown type "${name}"`);
  return id;
};
export const skillId = (name: string): number => {
  const id = SKILL_BY_NAME.get(name);
  if (id === undefined) throw new Error(`V11: unknown skill "${name}"`);
  return id;
};
export const typeName = (id: number): string => TYPES[String(id)]?.name ?? `Type ${id}`;

export const DAY = 86_400_000;
export const HOUR = 3_600_000;

export const COMMUNITY_ID = 'coldharbor-circle';
export const COMMUNITY_NAME = 'Cold Harbor Circle';
export const INVITE_CODE = 'COLDHARBOR7';

export interface Pilot {
  id: number;
  name: string;
  ownerHash: string;
  corpId: number;
  corpName: string;
  corpTicker: string;
}

export const EMBC = { id: 98_000_031, name: 'Ember Covenant', ticker: 'EMBC' };
export const SWYD = { id: 98_000_041, name: 'Saltwind Yards', ticker: 'SWYD' };
const HFIND = { id: CORPORATION.id, name: CORPORATION.name, ticker: CORPORATION.ticker };

const pilot = (id: number, name: string, hash: string, corp: { id: number; name: string; ticker: string }): Pilot => ({
  id, name, ownerHash: hash, corpId: corp.id, corpName: corp.name, corpTicker: corp.ticker,
});

export const P_ARDEN = pilot(ARDEN.id, ARDEN.name, ARDEN.ownerHash, HFIND);
export const P_RHEA = pilot(90_000_021, 'Rhea Callisto', 'WORLD-RHEA', HFIND);
export const P_SELA = pilot(90_000_031, 'Sela Marrow', 'WORLD-SELA', EMBC);
export const P_BRANN = pilot(90_000_041, 'Brann Oakes', 'WORLD-BRANN', SWYD);
export const P_JUNO = pilot(90_000_042, 'Juno Kade', 'WORLD-JUNO', SWYD);
export const P_VEX = pilot(90_000_051, 'Vex Halloran', 'WORLD-VEX', EMBC);

export const MEMBERS: readonly Pilot[] = [P_ARDEN, P_RHEA, P_SELA, P_BRANN, P_JUNO];
export const ALL_PILOTS: readonly Pilot[] = [...MEMBERS, P_VEX];
export const CORPS = [HFIND, EMBC, SWYD];
export const uidOf = (p: Pilot) => `char:${p.id}`;
export const pilotById = (id: number) => ALL_PILOTS.find((p) => p.id === id);

export const OWNER_HASH_BY_ID: Record<number, string> = Object.fromEntries([
  ...ALL_PILOTS.map((p) => [p.id, p.ownerHash]),
  [90_000_011, 'WORLD-MIRA'],
  [90_000_012, 'WORLD-TOBIN'],
]);

export const MTU_BPO = typeId('Mobile Tractor Unit Blueprint');
export const MTU = typeId('Mobile Tractor Unit');

export interface Place {
  station: string;
  system: string;
  stationId: number;
  systemId: number;
}
export const HYKKOTA: Place = {
  station: 'Hykkota 4 - Moon 7 - Expert Housing Production Plant',
  system: 'Hykkota',
  stationId: 60_003_109,
  systemId: 0,
};
export const NOURVUKAIKEN: Place = {
  station: 'Nourvukaiken 3 - Caldari Navy Assembly Plant',
  system: 'Nourvukaiken',
  stationId: 60_003_832,
  systemId: 30_001_376,
};
export const TUNTTARAS: Place = {
  station: 'Tunttaras 10 - Moon 3 - Caldari Navy Logistic Support',
  system: 'Tunttaras',
  stationId: 60_003_826,
  systemId: 30_001_379,
};
export const MAURASI: Place = {
  station: 'Maurasi 9 - Moon 12 - Caldari Navy Assembly Plant',
  system: 'Maurasi',
  stationId: 60_003_763,
  systemId: 0,
};

export interface SharedBp {
  name: string;
  me: number;
  te: number;
  runs: number;
  at: Place;
}
const bpo = (name: string, me: number, te: number, at: Place): SharedBp => ({ name, me, te, runs: -1, at });
const bpc = (name: string, me: number, te: number, runs: number, at: Place): SharedBp => ({ name, me, te, runs, at });

export const LIBRARY: Record<number, SharedBp[]> = {
  [P_BRANN.id]: [
    bpo('Mobile Tractor Unit Blueprint', 10, 20, HYKKOTA),
    bpo('Mobile Depot Blueprint', 10, 20, HYKKOTA),
    bpo('Salvager I Blueprint', 10, 20, HYKKOTA),
    bpo('Salvager II Blueprint', 8, 16, HYKKOTA),
    bpo('Small Tractor Beam II Blueprint', 10, 20, HYKKOTA),
    bpo('Medium Shield Booster II Blueprint', 6, 10, HYKKOTA),
    bpo('Multispectrum Shield Hardener II Blueprint', 10, 20, HYKKOTA),
    bpo('Warp Scrambler II Blueprint', 8, 14, HYKKOTA),
    bpo('Drone Link Augmentor II Blueprint', 4, 8, HYKKOTA),
    bpc('Hammerhead II Blueprint', 10, 20, 20, HYKKOTA),
    bpc('Warrior II Blueprint', 10, 20, 30, HYKKOTA),
    bpo('Cap Booster 400 Blueprint', 10, 20, HYKKOTA),
    bpo('Scourge Fury Heavy Missile Blueprint', 5, 10, HYKKOTA),
    bpo('Tracking Computer II Blueprint', 7, 12, HYKKOTA),
    bpo('Hornet II Blueprint', 10, 20, HYKKOTA),
  ],
  [P_RHEA.id]: [
    bpo('Nanite Repair Paste Blueprint', 10, 20, NOURVUKAIKEN),
    bpo('Hobgoblin II Blueprint', 10, 20, NOURVUKAIKEN),
    bpo('Heavy Missile Launcher II Blueprint', 7, 12, NOURVUKAIKEN),
    bpo('Drone Damage Amplifier II Blueprint', 6, 10, NOURVUKAIKEN),
    bpo('Damage Control II Blueprint', 8, 14, TUNTTARAS),
  ],
  [P_SELA.id]: [
    bpo('Ballistic Control System II Blueprint', 8, 14, MAURASI),
    bpo('Rapid Light Missile Launcher II Blueprint', 5, 8, MAURASI),
    bpo('Gila Blueprint', 2, 4, MAURASI),
  ],
  [P_JUNO.id]: [bpo('Medium Core Defense Field Extender I Blueprint', 0, 0, HYKKOTA)],
  [P_ARDEN.id]: [
    bpo('Nanite Repair Paste Blueprint', 10, 20, NOURVUKAIKEN),
    bpo('Hobgoblin II Blueprint', 9, 18, NOURVUKAIKEN),
    bpo('Large Shield Extender II Blueprint', 10, 20, NOURVUKAIKEN),
    bpo('Medium Shield Extender II Blueprint', 10, 20, NOURVUKAIKEN),
    bpo('Cap Booster 400 Blueprint', 8, 16, TUNTTARAS),
    bpo('Warp Scrambler II Blueprint', 10, 18, NOURVUKAIKEN),
  ],
};

export const FIT_NAME = 'Circle Gila';
export const GILA = typeId('Gila');

export function gilaFit(): FittingShareInput {
  const m = (names: string[], extra: Record<number, number> = {}) =>
    names.map((name, slotIndex) => ({
      slotIndex,
      typeId: typeId(name),
      state: 'active' as const,
      ...(extra[slotIndex] ? { chargeTypeId: extra[slotIndex] } : {}),
    }));
  const scourge = typeId('Scourge Fury Heavy Missile');
  return {
    hullTypeId: GILA,
    name: FIT_NAME,
    modules: {
      high: m(Array(4).fill('Heavy Missile Launcher II'), { 0: scourge, 1: scourge, 2: scourge, 3: scourge }),
      mid: m(['Medium Shield Booster II', 'Multispectrum Shield Hardener II', 'Multispectrum Shield Hardener II', '5MN Microwarpdrive II']),
      low: m(['Ballistic Control System II', 'Damage Control II', 'Drone Damage Amplifier II']),
      rig: m(['Medium Core Defense Field Extender I', 'Medium Core Defense Field Extender I', 'Medium Core Defense Operational Solidifier I']),
      subsystem: [],
    },
    drones: [{ typeId: typeId('Hammerhead II'), count: 2, active: 2 }],
    fighters: [],
    cargo: [],
  };
}

export async function gilaFitCode(): Promise<string> {
  const result = await encodeFittingShare(gilaFit());
  if (!result.ok) throw new Error('V11: Gila fit too large');
  return result.payload;
}

export const PLAN_NAME = 'Into a Gila';
export const PLAN_ENTRIES: [string, number][] = [
  ['Spaceship Command', 4],
  ['Gallente Cruiser', 4],
  ['Caldari Cruiser', 5],
  ['Drones', 5],
  ['Drone Interfacing', 4],
  ['Medium Drone Operation', 4],
  ['Heavy Drone Operation', 3],
  ['Missile Launcher Operation', 5],
  ['Heavy Missiles', 4],
  ['Shield Operation', 5],
  ['Shield Management', 5],
  ['Shield Upgrades', 4],
  ['Tactical Shield Manipulation', 4],
  ['Weapon Upgrades', 5],
];
export const PLAN_ID = 'v11-into-a-gila';

export const SALVAGE_LINES: [string, number][] = [
  ['Melted Capacitor Console', 124],
  ['Damaged Artificial Neural Network', 46],
  ['Tripped Power Circuit', 212],
  ['Burned Logic Circuit', 70],
  ['Contaminated Nanite Compound', 39],
  ['Alloyed Tritanium Bar', 905],
  ['Conductive Polymer', 75],
  ['Charred Micro Circuit', 90],
  ['Smashed Trigger Unit', 31],
  ['Ward Console', 18],
  ['Lorentz Fluid', 12],
  ['Fried Interface Circuit', 9],
  ['Broken Drone Transceiver', 54],
  ['Armor Plates', 140],
];
export const SALVAGE_TEXT = SALVAGE_LINES.map(([name, qty]) => `${name}\t${qty}`).join('\n');
export const FLEET_NAMES = ['Arden Kessil', 'Sela Marrow', 'Brann Oakes', 'Juno Kade', 'Rhea Callisto', 'Vex Halloran'];
export const FLEET_TEXT = FLEET_NAMES.join('\n');

export const BUYBACK_RATE = 90;
export const BUYBACK_HUB = 'jita' as const;
