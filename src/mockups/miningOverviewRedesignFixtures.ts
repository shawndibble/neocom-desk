import {
  buildAppraisal,
  refineFromDetail,
  priceOnBasis,
  type Appraisal,
  type AppraisalItem,
  type RefineBasis,
} from '@/engine/market/appraisal';
import { buildRefineBreakdown } from '@/engine/market/refineBreakdown';

export const PRICE_PERCENT = 90;
export const TAX_RATE = 0.036;
export const EFFICIENCY = 0.7;

const TRITANIUM = 34;
const PYERITE = 35;
const MEXALLON = 36;
const ISOGEN = 37;

export const MINERAL_NAMES = new Map<number, string>([
  [TRITANIUM, 'Tritanium'],
  [PYERITE, 'Pyerite'],
  [MEXALLON, 'Mexallon'],
  [ISOGEN, 'Isogen'],
]);

const MINERAL_BUY: Record<number, number> = {
  [TRITANIUM]: 3.9,
  [PYERITE]: 9.1,
  [MEXALLON]: 82,
  [ISOGEN]: 118,
};
const MINERAL_SELL: Record<number, number> = {
  [TRITANIUM]: 4.4,
  [PYERITE]: 10.2,
  [MEXALLON]: 88,
  [ISOGEN]: 131,
};

interface Ore {
  typeId: number;
  name: string;
  buy: number;
  sell: number;
  m3: number;
  materials: { typeId: number; quantity: number }[];
}

const ORES: Record<string, Ore> = {
  veldspar: {
    typeId: 1230,
    name: 'Veldspar',
    buy: 15.2,
    sell: 17.1,
    m3: 0.1,
    materials: [{ typeId: TRITANIUM, quantity: 400 }],
  },
  scordite: {
    typeId: 1228,
    name: 'Scordite',
    buy: 13.6,
    sell: 15.9,
    m3: 0.15,
    materials: [
      { typeId: TRITANIUM, quantity: 150 },
      { typeId: PYERITE, quantity: 90 },
    ],
  },
  plagioclase: {
    typeId: 18,
    name: 'Plagioclase',
    buy: 38.5,
    sell: 44.9,
    m3: 0.35,
    materials: [
      { typeId: TRITANIUM, quantity: 175 },
      { typeId: MEXALLON, quantity: 70 },
    ],
  },
  omber: {
    typeId: 1227,
    name: 'Omber',
    buy: 52,
    sell: 58.5,
    m3: 0.6,
    materials: [
      { typeId: PYERITE, quantity: 90 },
      { typeId: ISOGEN, quantity: 75 },
    ],
  },
};

export const ORE_NAMES = new Map(Object.values(ORES).map((ore) => [ore.typeId, ore.name]));

function item(ore: Ore, quantity: number): AppraisalItem {
  return {
    typeId: ore.typeId,
    name: ore.name,
    quantity,
    buy: ore.buy,
    sell: ore.sell,
    unitVolume: ore.m3,
    refine: refineFromDetail(
      quantity,
      {
        portionSize: 100,
        materials: ore.materials,
        efficiency: EFFICIENCY,
        materialPrices: MINERAL_BUY,
        materialSellPrices: MINERAL_SELL,
      },
      TAX_RATE
    ),
  };
}

export interface MockRow {
  key: string;
  date: string;
  character: string;
  system: string;
  security: number;
  appraisal: Appraisal;
  m3: number;
  units: number;
  ores: string;
}

interface RowSpec {
  date: string;
  character: string;
  system: string;
  security: number;
  lines: [keyof typeof ORES, number][];
}

const SPECS: RowSpec[] = [
  {
    date: '2026-12-05',
    character: 'Aria Vex',
    system: 'Efa',
    security: 0.4,
    lines: [
      ['plagioclase', 41_250],
      ['omber', 18_920],
    ],
  },
  {
    date: '2026-12-05',
    character: 'Korr Daltan',
    system: 'Efa',
    security: 0.4,
    lines: [['veldspar', 96_400]],
  },
  {
    date: '2026-12-04',
    character: 'Aria Vex',
    system: 'Kehour',
    security: 0.6,
    lines: [
      ['scordite', 64_015],
      ['veldspar', 22_310],
    ],
  },
  {
    date: '2026-12-03',
    character: 'Aria Vex',
    system: 'Efa',
    security: 0.4,
    lines: [['plagioclase', 58_733]],
  },
  {
    date: '2026-12-02',
    character: 'Korr Daltan',
    system: 'Kehour',
    security: 0.6,
    lines: [
      ['omber', 31_004],
      ['scordite', 12_090],
    ],
  },
];

export const ROWS: MockRow[] = SPECS.map((spec) => {
  const items = spec.lines.map(([ore, quantity]) => item(ORES[ore], quantity));
  return {
    key: `${spec.date}:${spec.character}:${spec.system}`,
    date: spec.date,
    character: spec.character,
    system: spec.system,
    security: spec.security,
    appraisal: buildAppraisal(items, PRICE_PERCENT),
    m3: items.reduce((sum, i) => sum + i.quantity * (i.unitVolume ?? 0), 0),
    units: items.reduce((sum, i) => sum + i.quantity, 0),
    ores: items.map((i) => i.name).join(', '),
  };
});

export interface RowFigures {
  buy: number;
  sell: number;
  asIs: number;
  refined: number;
  winner: 'raw' | 'refined' | null;
}

export function rowFigures(row: MockRow, basis: RefineBasis): RowFigures {
  const breakdown = buildRefineBreakdown({
    appraisal: row.appraisal,
    pricePercent: PRICE_PERCENT,
    taxRate: TAX_RATE,
    basis,
  });
  const buy = row.appraisal.totals.buy;
  const sell = row.appraisal.totals.sell;
  const asIs = priceOnBasis(basis, buy, sell) ?? 0;
  const winner = breakdown.total > asIs ? 'refined' : asIs > breakdown.total ? 'raw' : null;
  return { buy, sell, asIs, refined: breakdown.total, winner };
}

export function typeComparison(basis: RefineBasis) {
  const byType = new Map<
    number,
    { typeId: number; typeName: string; rawValue: number; refineValue: number }
  >();
  for (const row of ROWS) {
    const breakdown = buildRefineBreakdown({
      appraisal: row.appraisal,
      pricePercent: PRICE_PERCENT,
      taxRate: TAX_RATE,
      basis,
    });
    for (const line of breakdown.items) {
      const entry = byType.get(line.typeId) ?? {
        typeId: line.typeId,
        typeName: line.name,
        rawValue: 0,
        refineValue: 0,
      };
      entry.rawValue += line.asIs;
      entry.refineValue += line.refined + line.leftoverValue;
      byType.set(line.typeId, entry);
    }
  }
  return [...byType.values()];
}
