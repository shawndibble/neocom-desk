import type { Page } from '@playwright/test';
import { contracts } from '../../../sandbox/socialEsi';
import { ARDEN, STATIONS } from '../../world/cast';
import { worldNow } from '../../world/clock';
import { openWorld, type WorldOptions } from '../../world/world';
import { BUYBACK } from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };

function buybackContract() {
  const issued = worldNow() - BUYBACK.issuedAgoMs;
  return {
    contract_id: BUYBACK.id,
    issuer_id: BUYBACK.issuerId,
    issuer_corporation_id: BUYBACK.corporationId,
    assignee_id: ARDEN.id,
    acceptor_id: 0,
    availability: 'personal',
    for_corporation: false,
    type: 'item_exchange',
    status: 'outstanding',
    title: 'Mineral buyback',
    price: BUYBACK.price,
    reward: 0,
    volume: 4_200,
    date_issued: new Date(issued).toISOString(),
    date_expired: new Date(issued + BUYBACK.lifetimeMs).toISOString(),
    start_location_id: STATIONS.nourvukaiken,
    end_location_id: STATIONS.nourvukaiken,
  };
}

async function installB14(page: Page): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    if (route.request().method() !== 'GET') return route.fallback();
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { ...ACAO, 'x-pages': '1' },
        body: JSON.stringify(body),
      });
    if (path.replace(/\/$/, '') === `/characters/${ARDEN.id}/contracts`)
      return json([buybackContract(), ...contracts()]);
    if (path.replace(/\/$/, '') === `/characters/${ARDEN.id}/contracts/${BUYBACK.id}/items`)
      return json(
        BUYBACK.items.map((item, i) => ({
          record_id: BUYBACK.id * 10 + i,
          type_id: item.typeId,
          quantity: item.quantity,
          is_included: true,
          is_singleton: false,
        }))
      );
    return route.fallback();
  });
}

export async function openB14(page: Page, path: string, options: WorldOptions = {}): Promise<void> {
  await openWorld(page, path, { ...options, before: installB14 });
}
