import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { CHARACTER_ID, CORPORATION_ID } from '../../../../e2e/support/fixtureData';
import { DAY_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7561-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
};

const NAMES: Record<number, string> = {
  [CHARACTER_ID]: 'Arden Kessil',
  90000301: 'Joran Vex',
  90000302: 'Seren Drave',
  90000303: 'Kael Mirren',
  90000304: 'Ilsa Northwind With A Long Name',
};
const ago = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();
const track = (id: number, darkDays: number) => ({
  character_id: id,
  logon_date: ago(darkDays + 1),
  logoff_date: ago(darkDays),
  start_date: ago(500),
  ship_type_id: null,
  location_id: null,
});

const MEMBERS = Object.keys(NAMES).map(Number);
const ROLES = [
  { character_id: CHARACTER_ID, roles: ['Director'] },
  { character_id: 90000301, roles: ['Director', 'Accountant'] },
  { character_id: 90000302, roles: ['Hangar_Take_3', 'Station_Manager'] },
  { character_id: 90000303, roles: ['Hangar_Take_3'] },
  { character_id: 90000304, roles: ['Director'] },
];
const HISTORY = [
  {
    changed_at: ago(3),
    character_id: 90000303,
    issuer_id: CHARACTER_ID,
    role_type: 'roles',
    old_roles: [],
    new_roles: ['Hangar_Take_3'],
  },
];

async function install(page: Page) {
  await page.route('https://esi.evetech.net/**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/').replace(/\/$/, '');
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
        body: JSON.stringify(body),
      });
    const corp = `/corporations/${CORPORATION_ID}`;
    if (path === '/universe/names' && route.request().method() === 'POST') {
      const ids = JSON.parse(route.request().postData() ?? '[]') as number[];
      if (ids.some((id) => NAMES[id]))
        return json(
          ids.map((id) => ({ id, name: NAMES[id] ?? `Pilot ${id}`, category: 'character' }))
        );
      return route.fallback();
    }
    if (path === `/characters/${CHARACTER_ID}/roles`) return json({ roles: ['Director'] });
    if (path === `${corp}/members`) return json(MEMBERS);
    if (path === `${corp}/membertracking`)
      return json([
        track(CHARACTER_ID, 0),
        track(90000301, 41),
        track(90000302, 17),
        track(90000303, 1),
        track(90000304, 63),
      ]);
    if (path === `${corp}/roles`) return json(ROLES);
    if (path === `${corp}/roles/history`) return json(HISTORY);
    if (path === `${corp}/titles` || path === `${corp}/members/titles`) return json([]);
    return route.fallback();
  });
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`roles audit risk, ${size}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await openWorld(page, './corp/members/roles', { warm: false, before: install });
    await expect(page.getByText('Joran Vex').first()).toBeVisible({ timeout: 90_000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/roles-${size}.png`, scale: 'css', fullPage: true });
  });
}
