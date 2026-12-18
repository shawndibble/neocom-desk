import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';

export const KILN = { name: 'Kiln Point Industries', ticker: 'KILN' } as const;

export const SCENE_AT = Date.UTC(2026, 11, 14, 15, 0, 0);

export const FUEL_BLOCK = 4247;
export const FUEL_BLOCK_PRICE = 18_600;

export const STRUCTURE_TYPE = { azbel: 35826, raitaru: 35825, athanor: 35835 } as const;
export const HOME_SYSTEM = 30002187;

export const REAL_SERVICES = {
  manufacturing: 'Manufacturing (Standard)',
  research: 'Research',
  invention: 'Invention',
  drill: 'Moon Drilling',
  reprocessing: 'Reprocessing',
} as const;

export interface Station {
  id: number;
  typeId: number;
  name: string;
  kind: 'engineering' | 'refinery';
  blocksPerDay: number;
  fuelDaysLeft: number;
}

export const STATIONS_V23: readonly Station[] = [
  {
    id: 1_040_000_000_201,
    typeId: STRUCTURE_TYPE.azbel,
    name: 'Kiln Point - Foundry One',
    kind: 'engineering',
    blocksPerDay: 648,
    fuelDaysLeft: 24,
  },
  {
    id: 1_040_000_000_202,
    typeId: STRUCTURE_TYPE.raitaru,
    name: 'Kiln Point - Ember Works',
    kind: 'engineering',
    blocksPerDay: 648,
    fuelDaysLeft: 5,
  },
  {
    id: 1_040_000_000_203,
    typeId: STRUCTURE_TYPE.raitaru,
    name: 'Kiln Point - Slag Annex',
    kind: 'engineering',
    blocksPerDay: 648,
    fuelDaysLeft: 6,
  },
  {
    id: 1_040_000_000_204,
    typeId: STRUCTURE_TYPE.raitaru,
    name: 'Kiln Point - Crucible',
    kind: 'engineering',
    blocksPerDay: 648,
    fuelDaysLeft: 19,
  },
  {
    id: 1_040_000_000_211,
    typeId: STRUCTURE_TYPE.athanor,
    name: 'Kiln Point - Moon Pot Alpha',
    kind: 'refinery',
    blocksPerDay: 288,
    fuelDaysLeft: 21,
  },
  {
    id: 1_040_000_000_212,
    typeId: STRUCTURE_TYPE.athanor,
    name: 'Kiln Point - Moon Pot Beta',
    kind: 'refinery',
    blocksPerDay: 288,
    fuelDaysLeft: 17,
  },
  {
    id: 1_040_000_000_213,
    typeId: STRUCTURE_TYPE.athanor,
    name: 'Kiln Point - Moon Pot Gamma',
    kind: 'refinery',
    blocksPerDay: 288,
    fuelDaysLeft: 28,
  },
];

export const state = { researchOffline: false, liskStripped: false };

export const servicesOf = (s: Station): [string, string][] =>
  s.kind === 'refinery'
    ? [
        [REAL_SERVICES.drill, 'online'],
        [REAL_SERVICES.reprocessing, 'online'],
      ]
    : [
        [REAL_SERVICES.manufacturing, 'online'],
        [REAL_SERVICES.research, state.researchOffline ? 'offline' : 'online'],
        [REAL_SERVICES.invention, 'online'],
      ];

export const blocksPerDay = (s: Station): number =>
  s.kind === 'engineering' && state.researchOffline ? 432 : s.blocksPerDay;

export const MASTER_BALANCE = 26_500_000_000;
export const DIVISIONS = [
  { division: 1, balance: MASTER_BALANCE },
  { division: 2, balance: 1_400_000_000 },
  { division: 3, balance: 0 },
  { division: 4, balance: 310_000_000 },
  { division: 5, balance: 0 },
  { division: 6, balance: 0 },
  { division: 7, balance: 0 },
];
export const DIVISION_NAMES = {
  wallet: [
    { division: 1, name: 'Master Wallet' },
    { division: 2, name: 'Moon Tax' },
    { division: 3, name: 'Fuel' },
    { division: 4, name: 'Freight' },
    { division: 5, name: 'Ops' },
    { division: 6, name: 'Spare' },
    { division: 7, name: 'Buyback' },
  ],
  hangar: [
    { division: 1, name: 'Main Hangar' },
    { division: 2, name: 'Ship Stock' },
    { division: 3, name: 'Fuel' },
    { division: 4, name: 'Materials' },
    { division: 5, name: 'Ops' },
    { division: 6, name: 'Spare' },
    { division: 7, name: 'Buyback' },
  ],
};

export const when = (days: number, hours = 0) =>
  new Date(SCENE_AT - days * DAY_MS - hours * HOUR_MS).toISOString();

interface Line {
  ref: string;
  total: number;
  rows: number;
}

const INCOME: Line[] = [
  { ref: 'contract_price', total: 6_250_000_000, rows: 25 },
  { ref: 'contract_reward', total: 1_350_000_000, rows: 30 },
  { ref: 'planetary_export_tax', total: 380_000_000, rows: 20 },
  { ref: 'planetary_import_tax', total: 220_000_000, rows: 20 },
  { ref: 'bounty_prizes', total: 500_000_000, rows: 30 },
  { ref: 'player_donation', total: 320_000_000, rows: 3 },
  { ref: 'reprocessing_tax', total: 110_000_000, rows: 20 },
  { ref: 'industry_job_tax', total: 220_000_000, rows: 20 },
];

const SPEND: Line[] = [
  { ref: 'industry_job_tax', total: -800_000_000, rows: 25 },
  { ref: 'contract_price', total: -900_000_000, rows: 12 },
];

let counter = 8_230_000;
const spread = (line: Line) =>
  Array.from({ length: line.rows }, (_, i) => ({
    id: counter++,
    date: when((i * 29) / line.rows + 0.4, (i * 7) % 23),
    ref_type: line.ref,
    amount: Math.round(line.total / line.rows),
    balance: MASTER_BALANCE,
    description: '',
    first_party_id: 90_023_000 + (i % 9),
    second_party_id: 98_000_001,
  }));

export const FUEL_BUY_BLOCKS = Math.round(1_930_000_000 / FUEL_BLOCK_PRICE);

export const MATERIAL_BUYS: [number, number, number][] = [
  [34, 410_000_000, 5.2],
  [35, 90_000_000, 12],
  [36, 40_000_000, 52],
  [37, 12_000_000, 90],
  [11399, 4_000_000, 160],
  [11537, 100_000, 5_000],
];

const transactions = (() => {
  const rows: object[] = [];
  const add = (typeId: number, quantity: number, unit: number, at: number) => {
    const id = counter++;
    rows.push({
      transaction_id: id,
      date: when(at, (id % 19) + 1),
      type_id: typeId,
      unit_price: unit,
      quantity,
      is_buy: true,
      client_id: 90_023_001,
      location_id: 60008494,
      journal_ref_id: id + 1_000_000,
    });
  };
  for (let d = 0; d < 30; d++)
    add(FUEL_BLOCK, Math.round(FUEL_BUY_BLOCKS / 30), FUEL_BLOCK_PRICE, d + 0.3);
  const matSpend = 6_200_000_000;
  const weights = MATERIAL_BUYS.map(([, q, p]) => q * p);
  const sum = weights.reduce((a, b) => a + b, 0);
  MATERIAL_BUYS.forEach(([typeId, , price], i) => {
    const spend = (matSpend * weights[i]!) / sum;
    for (let d = 0; d < 10; d++) add(typeId, Math.round(spend / 10 / price), price, d * 3 + 0.6);
  });
  return rows as {
    transaction_id: number;
    date: string;
    type_id: number;
    unit_price: number;
    quantity: number;
    journal_ref_id: number;
  }[];
})();

export const TRANSACTIONS = transactions;

export const JOURNAL = [
  ...INCOME.flatMap(spread),
  ...SPEND.flatMap(spread),
  ...TRANSACTIONS.map((t) => ({
    id: t.journal_ref_id,
    date: t.date,
    ref_type: 'market_transaction',
    amount: -t.unit_price * t.quantity,
    balance: MASTER_BALANCE,
    description: '',
    first_party_id: 98_000_001,
    second_party_id: 90_023_001,
  })),
].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
