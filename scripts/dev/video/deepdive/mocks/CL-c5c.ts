/** C5c: Arden's clones. Worn: modest implants; jump clones in Jita, Amarr and Dodixie; last jump 9 h ago. */
import type { Page } from '@playwright/test';
import { BASE_PRICE, basePrice } from '../catalog';
import { STATIONS } from '../cast';
import { HOUR_MS } from '../../../../../src/lib/age';

const LIMITED_OCULAR = 13283;
const LIMITED_NEURAL = 13285;
const OCULAR_IMPROVED = 10217;
const NEURAL_IMPROVED = 10213;
const OCULAR_BASIC = 9899;
const NEURAL_BASIC = 9942;
const MEMORY_IMPROVED = 10209;
const CYBER_IMPROVED = 10222;
const CYBER_STANDARD = 10221;
const SOCIAL_STANDARD = 10225;
const MEMORY_STANDARD = 10208;

export const WORN = [LIMITED_OCULAR, LIMITED_NEURAL, CYBER_STANDARD];
export const CLONES = [
  { id: 71_001, station: STATIONS.jita, implants: [MEMORY_IMPROVED, CYBER_IMPROVED] },
  { id: 71_002, station: STATIONS.amarr, implants: [OCULAR_IMPROVED, NEURAL_IMPROVED, MEMORY_STANDARD] },
  { id: 71_003, station: STATIONS.dodixie, implants: [OCULAR_BASIC, NEURAL_BASIC, SOCIAL_STANDARD] },
];
const PRICES: Record<number, number> = {
  [LIMITED_OCULAR]: 1_150_000,
  [LIMITED_NEURAL]: 980_000,
  [CYBER_STANDARD]: 12_400_000,
  [OCULAR_IMPROVED]: 64_000_000,
  [NEURAL_IMPROVED]: 58_500_000,
  [MEMORY_STANDARD]: 11_800_000,
  [OCULAR_BASIC]: 3_300_000,
  [NEURAL_BASIC]: 2_900_000,
  [SOCIAL_STANDARD]: 9_600_000,
  [MEMORY_IMPROVED]: 61_000_000,
  [CYBER_IMPROVED]: 57_000_000,
};

const ACAO = { 'access-control-allow-origin': '*' };
const json = (body: unknown) => ({ status: 200, contentType: 'application/json', headers: ACAO, body: JSON.stringify(body) });

export async function installC5cClones(page: Page) {
  await page.route(/esi\.evetech\.net\/.*characters\/90000001\/implants/, (route) => route.fulfill(json(WORN)));
  await page.route(/esi\.evetech\.net\/.*characters\/90000001\/clones/, (route) =>
    route.fulfill(
      json({
        home_location: { location_id: STATIONS.nourvukaiken, location_type: 'station' },
        jump_clones: CLONES.map((c) => ({ jump_clone_id: c.id, location_id: c.station, location_type: 'station', implants: c.implants })),
        last_clone_jump_date: new Date(Date.now() - 9 * HOUR_MS).toISOString(),
        last_station_change_date: new Date(Date.now() - 140 * 24 * HOUR_MS).toISOString(),
      })
    )
  );
  await page.route(/esi\.evetech\.net\/.*markets\/prices/, (route) => {
    const rows = [...Object.keys(BASE_PRICE).map(Number), ...Object.keys(PRICES).map(Number)];
    return route.fulfill(
      json(
        [...new Set(rows)].map((id) => ({ type_id: id, average_price: PRICES[id] ?? basePrice(id), adjusted_price: (PRICES[id] ?? basePrice(id)) * 0.97 }))
      )
    );
  });
}

export async function installC5cImplantPrices(page: Page) {
  await page.route('https://market.fuzzwork.co.uk/**', async (route) => {
    const types = (new URL(route.request().url()).searchParams.get('types') ?? '').split(',').map(Number).filter(Boolean);
    if (types.length === 0 || !types.every((id) => id in PRICES)) return route.fallback();
    const side = (price: number) => ({ max: String(price), min: String(price), volume: '12', orderCount: '4', weightedAverage: String(price), median: String(price) });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: ACAO,
      body: JSON.stringify(Object.fromEntries(types.map((id) => [String(id), { buy: side(PRICES[id] * 0.93), sell: side(PRICES[id]) }]))),
    });
  });
}
