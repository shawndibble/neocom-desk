import { readFileSync } from 'node:fs';
/** V7 (moon mining): the invented corporations, moon, ores and the virtual clock the takes run on. */
import { BASE_PRICE } from '../catalog';
import { ALLIANCE, ARDEN, SYSTEMS } from '../cast';

export const OREBC = { id: 98_000_201, name: 'Orebound Collective', ticker: 'OREBC' } as const;
export const CPLM = { id: 98_000_301, name: 'Copperline Mining', ticker: 'CPLM' } as const;
export const OREBOUND_ALLIANCE = ALLIANCE;
export const HEK = 30_002_053;
export const SAREKUWA = SYSTEMS.sarekuwa;
export const REFINERY = { id: 1_040_000_000_201, name: 'Orebound Refinery', fullName: 'Sarekuwa - Orebound Refinery' } as const;
export const MOON = { id: 40_139_207, name: 'Sarekuwa IV - Moon 3', systemId: SAREKUWA } as const;
export const COPPERLINE_MOON = { id: 40_139_811, name: 'Hek VIII - Moon 2', systemId: HEK } as const;
export const COPPERLINE_REFINERY = { id: 1_040_000_000_301, name: 'Hek - Copperline Drill' } as const;

export const BUYER = { id: 95_400_001, name: 'Brannoch Vale' } as const;
export const FLEETMATES = [
  { id: 90_000_011, name: 'Mira Voskane' },
  { id: 90_000_012, name: 'Tobin Raske' },
  { id: 95_400_011, name: 'Sennet Corvane' },
  { id: 95_400_012, name: 'Ilvara Thorne' },
] as const;

export const ORE = {
  euxenite: 45495,
  copiousEuxenite: 46290,
  twinklingEuxenite: 46291,
  cobaltite: 45494,
  twinklingCobaltite: 46289,
  titanite: 45496,
  scheelite: 45497,
  zeolites: 45490,
  sylvite: 45491,
  bitumens: 45492,
  coesite: 45493,
} as const;

const PRICES: [number, number][] = [
  [ORE.euxenite, 1450],
  [ORE.copiousEuxenite, 1670],
  [ORE.twinklingEuxenite, 2900],
  [ORE.cobaltite, 980],
  [46288, 1130],
  [ORE.twinklingCobaltite, 1960],
  [ORE.titanite, 760],
  [46292, 875],
  [46293, 1520],
  [ORE.scheelite, 620],
  [46294, 713],
  [46295, 1240],
  [ORE.zeolites, 1210],
  [ORE.sylvite, 1480],
  [ORE.bitumens, 990],
  [ORE.coesite, 1120],
];
const COMPRESSED: [number, number][] = [
  [62471, ORE.euxenite],
  [62472, ORE.copiousEuxenite],
  [62473, ORE.twinklingEuxenite],
  [62474, ORE.cobaltite],
  [62475, 46288],
  [62476, ORE.twinklingCobaltite],
  [62477, ORE.titanite],
  [62478, 46292],
  [62479, 46293],
  [62468, ORE.scheelite],
  [62469, 46294],
  [62470, 46295],
  [62463, ORE.zeolites],
  [62460, ORE.sylvite],
  [62454, ORE.bitumens],
  [62457, ORE.coesite],
];

const REPROCESSING = JSON.parse(
  readFileSync(new URL('../../../../../public/data/reprocessing.json', import.meta.url), 'utf8')
) as Record<string, { portionSize: number; materials: { typeID: number; quantity: number }[] }>;
const REFINED_SHARE = 0.85;

export function registerOrePrices(): void {
  for (const [id, price] of PRICES) BASE_PRICE[id] = price;
  const seen = new Set<number>();
  for (const [id, price] of PRICES) {
    const entry = REPROCESSING[String(id)];
    if (!entry) continue;
    const perPortion = entry.materials.reduce((sum, m) => sum + m.quantity, 0);
    for (const material of entry.materials) {
      if (seen.has(material.typeID)) continue;
      seen.add(material.typeID);
      BASE_PRICE[material.typeID] = Math.round((price * entry.portionSize * REFINED_SHARE) / perPortion);
    }
  }
  const priceOf = new Map(PRICES);
  for (const [compressed, raw] of COMPRESSED) BASE_PRICE[compressed] = priceOf.get(raw)!;
}

export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;
export const TODAY = '2026-11-28';
export const YESTERDAY = '2026-11-27';
export const MM_DD_TODAY = '11-28';
export const MM_DD_YESTERDAY = '11-27';
export const at = (hour: number, minute = 0, day = 28) => Date.UTC(2026, 10, day, hour, minute, 0);

export const POP_AT = at(19, 0);
export const POP_READY = at(16, 0);
export const POP_EXPIRES = at(19, 0, 30);

export const POP_ORE: { typeId: number; quantity: number }[] = [
  { typeId: ORE.euxenite, quantity: 26_000 },
  { typeId: ORE.copiousEuxenite, quantity: 9_000 },
  { typeId: ORE.twinklingEuxenite, quantity: 5_000 },
  { typeId: ORE.cobaltite, quantity: 28_000 },
  { typeId: ORE.twinklingCobaltite, quantity: 12_000 },
  { typeId: ORE.titanite, quantity: 30_000 },
  { typeId: ORE.scheelite, quantity: 24_000 },
];

export const MINED_TODAY: { typeId: number; name: string; quantity: number }[] = [
  { typeId: ORE.euxenite, name: 'Euxenite', quantity: 31_200 },
  { typeId: ORE.cobaltite, name: 'Cobaltite', quantity: 28_400 },
  { typeId: ORE.titanite, name: 'Titanite', quantity: 22_100 },
  { typeId: ORE.scheelite, name: 'Scheelite', quantity: 17_300 },
];
export const MINED_YESTERDAY: { typeId: number; name: string; quantity: number }[] = [
  { typeId: ORE.zeolites, name: 'Zeolites', quantity: 26_400 },
  { typeId: ORE.sylvite, name: 'Sylvite', quantity: 18_900 },
  { typeId: ORE.bitumens, name: 'Bitumens', quantity: 22_700 },
];

export const idNames = new Map<number, { name: string; category: string }>([
  [OREBC.id, { name: OREBC.name, category: 'corporation' }],
  [CPLM.id, { name: CPLM.name, category: 'corporation' }],
  [REFINERY.id, { name: REFINERY.fullName, category: 'structure' }],
  [COPPERLINE_REFINERY.id, { name: COPPERLINE_REFINERY.name, category: 'structure' }],
  [MOON.id, { name: MOON.name, category: 'moon' }],
  [COPPERLINE_MOON.id, { name: COPPERLINE_MOON.name, category: 'moon' }],
  [BUYER.id, { name: BUYER.name, category: 'character' }],
  ...FLEETMATES.map((m): [number, { name: string; category: string }] => [m.id, { name: m.name, category: 'character' }]),
]);

export const ARDEN_ID = ARDEN.id;
