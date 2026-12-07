import type { Page } from '@playwright/test';
import { mix } from '../../../sandbox/gen';
import { DAY_MS as DAY } from '../../../../../src/lib/age';
import { worldNow } from '../../world/clock';
import { aggregate, bookAt } from '../../world/market';
import { json } from './esi';
import { STATION, T, VEXOR_ITEMS } from './data';

const ACAO = { 'access-control-allow-origin': '*' };

export const jitaSell = (typeId: number): number =>
  Number(aggregate(bookAt(STATION.jita, typeId)).sell.min);
const valueOf = (lines: [number, number][]) =>
  lines.reduce((sum, [type, qty]) => sum + jitaSell(type) * qty, 0);

export const VEXOR_CONTRACT_ID = 190_500_001;
export const VEXOR_PROFIT_TARGET = 40_000_000;

interface Offer {
  contractId: number;
  regionId: number;
  locationId: number;
  lines: [typeId: number, quantity: number][];
  discount: number;
  profit?: number;
}

const SINQ = 10000032;
const FORGE = 10000002;

const OFFERS: Offer[] = [
  {
    contractId: VEXOR_CONTRACT_ID,
    regionId: SINQ,
    locationId: STATION.dodixie,
    lines: VEXOR_ITEMS,
    discount: 0,
    profit: VEXOR_PROFIT_TARGET,
  },
  {
    contractId: 190_500_002,
    regionId: SINQ,
    locationId: 60001864,
    lines: [[T.lse2, 30]],
    discount: 0,
    profit: 11_300_000,
  },
  {
    contractId: 190_500_003,
    regionId: SINQ,
    locationId: 60009676,
    lines: [
      [T.bcs2, 60],
      [T.dcu2, 40],
    ],
    discount: 0,
    profit: 7_600_000,
  },
  {
    contractId: 190_500_004,
    regionId: SINQ,
    locationId: 60011983,
    lines: [[T.hammerhead2, 200]],
    discount: 0,
    profit: 5_900_000,
  },
  {
    contractId: 190_500_005,
    regionId: SINQ,
    locationId: 60014740,
    lines: [[T.paste, 6_000]],
    discount: 0,
    profit: 14_800_000,
  },
  {
    contractId: 190_500_006,
    regionId: SINQ,
    locationId: 60001861,
    lines: [[T.mse2, 120]],
    discount: 0,
    profit: 3_100_000,
  },
  {
    contractId: 190_500_007,
    regionId: SINQ,
    locationId: 60011866,
    lines: [
      [T.nocxium, 80_000],
      [T.zydrine, 12_000],
    ],
    discount: 0,
    profit: 9_200_000,
  },
  {
    contractId: 190_500_008,
    regionId: SINQ,
    locationId: 60010927,
    lines: [[T.catalyst, 12]],
    discount: 0,
    profit: 2_700_000,
  },
  {
    contractId: 190_500_009,
    regionId: SINQ,
    locationId: 60011269,
    lines: [
      [T.lse2, 80],
      [T.mse2, 100],
    ],
    discount: 0,
    profit: 33_500_000,
  },
  {
    contractId: 190_500_010,
    regionId: SINQ,
    locationId: 60010453,
    lines: [[T.megacyte, 40_000]],
    discount: 0,
    profit: 21_400_000,
  },
  {
    contractId: 190_500_011,
    regionId: SINQ,
    locationId: 60011710,
    lines: [[T.morphite, 9_000]],
    discount: 0,
    profit: 48_900_000,
  },
  {
    contractId: 190_500_012,
    regionId: FORGE,
    locationId: STATION.jita,
    lines: [[T.mastodon, 1]],
    discount: 0,
    profit: 61_000_000,
  },
  {
    contractId: 190_500_013,
    regionId: FORGE,
    locationId: 60003757,
    lines: [[T.lse2, 100]],
    discount: 0,
    profit: 27_000_000,
  },
  {
    contractId: 190_500_014,
    regionId: FORGE,
    locationId: 60003760,
    lines: [[T.bcs2, 150]],
    discount: 0,
    profit: 18_000_000,
  },
];

export function offerAsking(offer: Offer): number {
  const value = valueOf(offer.lines);
  return Math.round((value - (offer.profit ?? 0)) / 1000) * 1000;
}

export function offerRows(): Record<number, unknown[]> {
  const byType: Record<number, unknown[]> = {};
  for (const offer of OFFERS) {
    const price = offerAsking(offer);
    for (const [typeId, quantity] of offer.lines) {
      (byType[typeId] ??= []).push({
        contractId: offer.contractId,
        regionId: offer.regionId,
        locationId: offer.locationId,
        typeId,
        price,
        isAuction: false,
        quantity,
        lineCount: offer.lines.length,
        dateExpired: worldNow() + (3 + (mix(offer.contractId) % 20)) * DAY,
      });
    }
  }
  return byType;
}

export async function installV10Offers(page: Page) {
  const byType = offerRows();
  const index = {
    lastSyncedAt: worldNow() - 18 * 60_000,
    regionIds: [SINQ, FORGE],
    types: Object.fromEntries(
      Object.entries(byType).map(([typeId, rows]) => [
        typeId,
        {
          count: rows.length,
          cheapest: Math.min(...(rows as { price: number }[]).map((row) => row.price)),
          objects: [`contract-offers/types/${typeId}.json`],
        },
      ])
    ),
  };
  await page.route('https://data.neocomdesk.com/contract-offers/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('index.json'))
      return route.fulfill({
        status: 200,
        headers: ACAO,
        contentType: 'application/json',
        body: JSON.stringify(index),
      });
    const typeId = /types\/(\d+)\.json/.exec(url)?.[1];
    return route.fulfill({
      status: 200,
      headers: ACAO,
      contentType: 'application/json',
      body: JSON.stringify(typeId ? (byType[Number(typeId)] ?? []) : []),
    });
  });
  await page.route(/esi\.evetech\.net\/.*contracts\/public\/items\/(\d+)/, (route) => {
    const id = Number(/items\/(\d+)/.exec(route.request().url())![1]);
    const offer = OFFERS.find((entry) => entry.contractId === id);
    if (!offer) return route.fallback();
    return json(
      route,
      offer.lines.flatMap(([typeId, quantity], index) =>
        Array.from({ length: offer.contractId === VEXOR_CONTRACT_ID ? quantity : 1 }, (_, n) => ({
          record_id: id * 100 + index * 10 + n,
          type_id: typeId,
          quantity: offer.contractId === VEXOR_CONTRACT_ID ? 1 : quantity,
          is_included: true,
          is_singleton: offer.contractId === VEXOR_CONTRACT_ID,
        }))
      )
    );
  });
}
