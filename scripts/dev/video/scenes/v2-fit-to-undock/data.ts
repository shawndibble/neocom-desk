import { readFileSync } from 'node:fs';

export const NOW = Date.UTC(2026, 11, 6, 20, 0, 0);

export const YONA = 30005017;
export const YONA_STATION = 60005227;
export const SEYLLIN = 30005020;
export const APORULIE = 30005019;
export const METSEREL = 30002637;
export const DODIXIE = 30002659;

export const DRAKE_FIT = readFileSync(new URL('./drake.eft', import.meta.url), 'utf8');

export const LOWERED_SKILLS: Readonly<Record<string, number>> = {
  'Tactical Shield Manipulation': 3,
  'Shield Operation': 2,
  'CPU Management': 4,
  'Weapon Upgrades': 4,
  'Heavy Missiles': 4,
  'Rapid Launch': 4,
  'Missile Bombardment': 3,
  'Warhead Upgrades': 4,
  'Missile Projection': 4,
  'Shield Management': 4,
};

export const CALDARI_NAVY = 1000035;

export const NAMES: ReadonlyMap<number, { name: string; category: string }> = new Map([
  [93_100_001, { name: 'Black Ledger Reavers', category: 'corporation' }],
  [93_100_002, { name: 'Seyllin Toll Authority', category: 'corporation' }],
  [93_200_001, { name: 'Gatecrasher Syndicate', category: 'alliance' }],
  ...[
    'Veyra Dunmarch',
    'Kolten Ashvale',
    'Ryssa Orlund',
    'Teague Morrow',
    'Isolde Farrane',
    'Brannic Holt',
    'Nessa Quillfeather',
    'Dorran Vael',
    'Ilsa Thornwick',
    'Garrick Mose',
  ].map((name, index) => [93_000_001 + index, { name, category: 'character' }] as const),
]);

export const VICTIMS: readonly (readonly [ship: string, pilot: number])[] = [
  ['Iteron Mark V', 93_000_005],
  ['Badger', 93_000_006],
  ['Retriever', 93_000_007],
  ['Catalyst', 93_000_008],
  ['Occator', 93_000_009],
  ['Bestower', 93_000_010],
];

export const ATTACKER_SHIPS = ['Thrasher', 'Catalyst', 'Talwar', 'Cormorant', 'Hurricane', 'Sabre'];

export const GATES: ReadonlyMap<number, { name: string; system: number; to: number }> = new Map([
  [50_002_001, { name: 'Stargate (Aporulie)', system: SEYLLIN, to: APORULIE }],
  [50_002_002, { name: 'Stargate (Metserel)', system: SEYLLIN, to: METSEREL }],
]);

export interface FakeKill {
  gate: number;
  ageMin: number;
  victim: number;
  attackers: number;
}

export const KILLS: readonly FakeKill[] = [
  ...[9, 24, 47].map((ageMin, i) => ({
    gate: i === 1 ? 50_002_002 : 50_002_001,
    ageMin,
    victim: i,
    attackers: 3 + i,
  })),
  ...[130, 310, 520, 790].map((ageMin, i) => ({
    gate: i % 2 ? 50_002_002 : 50_002_001,
    ageMin,
    victim: 3 + i,
    attackers: 2 + i,
  })),
];

export const YONA_HANGAR: readonly (readonly [name: string, quantity: number])[] = [
  ['Large Shield Extender II', 2],
  ['Damage Control II', 1],
  ['Scourge Heavy Missile', 2_000],
];
