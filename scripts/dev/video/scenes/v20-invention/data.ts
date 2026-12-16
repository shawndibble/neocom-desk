import { readFileSync } from 'node:fs';
import { BASE_PRICE } from '../../world/catalog';

export const NOW = Date.parse('2026-12-20T19:00:00Z');

export const TT = {
  ishtar: 12005,
  ishtarBlueprint: 12006,
  vexor: 626,
  vexorBlueprint: 971,
  datacoreGallente: 20410,
  datacoreMechanical: 20424,
  parity: 34204,
  attainment: 34202,
} as const;

export const PRICE_OVERRIDES: Record<number, number> = {
  12005: 134_700_000,
  626: 11_380_000,
  971: 88_400_000,
  11399: 18_580,
  11478: 520,
  11531: 38_990,
  11535: 21_190,
  11541: 34_070,
  11545: 7_502,
  11547: 99_490,
  11553: 40_000,
  11556: 31_500,
  3828: 10_290,
  20410: 92_300,
  20424: 22_570,
  20418: 91_960,
  34201: 309_200,
  34202: 2_062_000,
  34203: 646_600,
  34204: 710_300,
  34205: 178_300,
  34206: 172_200,
  34207: 2_378_000,
  34208: 4_266_000,
};

export function registerPrices(): void {
  for (const [id, price] of Object.entries(PRICE_OVERRIDES)) BASE_PRICE[Number(id)] = price;
}
registerPrices();

export interface AskRow {
  contractId: number;
  regionId: number;
  locationId: number;
  typeId: number;
  price: number;
  isAuction: boolean;
  quantity: number;
  isBlueprintCopy: boolean;
  me: number;
  te: number;
  runs: number;
  lineCount: number;
}

export const ISHTAR_ASKS = JSON.parse(
  readFileSync(new URL('./ishtarAsks.json', import.meta.url), 'utf8')
) as AskRow[];
