import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { MINUTE_MS } from '../../../../../src/lib/age';
import { worldNow } from '../../world/clock';
import { mix } from '../../../sandbox/gen';
import { json, type V10State } from './esi';

const systems = JSON.parse(
  readFileSync(new URL('../../../../../public/data/market/systems.json', import.meta.url), 'utf8')
) as { id: number; name: string; security: number; regionId: number }[];

const HOT: Record<string, [ships: number, pods: number]> = {
  Balle: [4, 1],
  Aufay: [2, 0],
  'Old Man Star': [1, 0],
};

export async function installV10Route(page: Page, state: V10State) {
  await page.route(/esi\.evetech\.net\/.*universe\/system_kills/, (route) =>
    json(
      route,
      systems.map((row) => {
        const hot = HOT[row.name];
        const quiet = row.security > 0.45 ? 0 : mix(row.id) % 4 === 0 ? 1 : 0;
        return {
          system_id: row.id,
          ship_kills: hot ? hot[0] : quiet,
          pod_kills: hot ? hot[1] : 0,
          npc_kills: 4 + (mix(row.id) % 40),
        };
      })
    )
  );
  await page.route(/esi\.evetech\.net\/.*universe\/system_jumps/, (route) =>
    json(
      route,
      systems.map((row) => ({ system_id: row.id, ship_jumps: 8 + (mix(row.id) % 90) }))
    )
  );
  await page.route('https://zkillboard.com/api/**', (route) => json(route, []));
  await page.route(/esi\.evetech\.net\/.*ui\/autopilot\/waypoint/, (route) => {
    state.waypointCalls.push(new URL(route.request().url()).search);
    return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
  });
}

export async function installV10Lawless(page: Page, systemIds: readonly number[] = []) {
  await page.route('https://data.neocomdesk.com/lawless-systems/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ systemIds, updatedAt: worldNow() - 4 * MINUTE_MS }),
    })
  );
}
