import type { Page } from '@playwright/test';
import { test, expect } from './support/testBase';
import { signInAndGoto } from './support/authSeed';
import { SCOPES } from './support/fixtureData';
import { mockPlannerColonies, withVariants, type Colony } from './support/piColonies';
import { expectNoPageOverflow } from './support/overflow';
import { mockHubPrices } from './support/piPrices';

type ColonyVariants = Record<number, Partial<Colony>>;

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

const JITA_I = 40009077;
const JITA_III = 40009080;
const JITA_IV = 40009082;

const DAILY: ColonyVariants = {
  [JITA_I]: { expiresInHours: 6, installedHoursAgo: 66 },
  [JITA_III]: { expiresInHours: -3, installedHoursAgo: 75 },
  [JITA_IV]: { idleBasics: 2 },
};

async function openColonies(page: Page, variants: ColonyVariants = DAILY): Promise<void> {
  await signInAndGoto(page, './planetary-industry/colonies');
  await mockPlannerColonies(page, withVariants(variants));
  await mockHubPrices(page);
  await page.goto('./planetary-industry/colonies');
  await expect(page.getByRole('heading', { name: "Today's check" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.locator('[data-colony-status]')).toHaveCount(4);
}

async function shot(page: Page, name: string): Promise<void> {
  const dir = process.env.PI_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test.describe('PI Colonies, the daily check', () => {
  test('leads with the next thing to do, and ranks colonies worst first', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await openColonies(page);

    await expect(page.getByText(/^Restart Jita III/)).toBeVisible();
    await expect(page.getByText('Log in next')).toBeVisible();

    const statuses = await page
      .locator('[data-colony-status]')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-colony-status')));
    expect(statuses[0]).toBe('stopped');
    expect(statuses[1]).toBe('expiring');
    expect(statuses.at(-1)).toBe('healthy');

    await shot(page, 'colonies-desk');
  });

  test('has no Advisor left: no panel, no Advisor links, the old URL lands here', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setViewportSize(DESKTOP);
    await openColonies(page);
    await expect(page.getByRole('heading', { name: 'Advisor' })).toHaveCount(0);
    await expect(page.locator('a[href*="advisor"]')).toHaveCount(0);

    await page.goto('./planetary-industry/advisor');
    await expect(page).toHaveURL(/\/planetary-industry\/colonies/);
    await expect(page.getByRole('heading', { name: "Today's check" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('expands a row in place to its extractors, production and launchpad', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await openColonies(page);

    const row = page.locator('[data-colony-status]').first();
    await row.getByRole('button', { name: /^Show details for / }).click();
    const region = row.getByRole('region');
    await expect(region.getByRole('heading', { name: 'Extractors' })).toBeVisible();
    await expect(region.getByRole('heading', { name: 'Production' })).toBeVisible();
    await expect(region.getByRole('heading', { name: 'Launchpad' })).toBeVisible();
    await expect(region.getByRole('link', { name: /Plan this colony/ })).toHaveAttribute(
      'href',
      /\/planetary-industry\/plan#plan-/
    );
    await shot(page, 'colonies-expanded-desk');
  });

  test('lays out at 390px without a sideways scroll, with 36px controls', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await openColonies(page);
    await expectNoPageOverflow(page);

    const row = page.locator('[data-colony-status]').first();
    for (const control of [
      row.getByRole('button', { name: /^Show details for / }),
      row.getByRole('button', { name: /^More actions for / }),
      row.locator('button', { hasText: /Restart|Haul|Fix|Add|Details/ }).first(),
    ]) {
      await expect(control).toBeVisible();
      await expect
        .poll(async () => (await control.boundingBox())?.height ?? 0)
        .toBeGreaterThanOrEqual(36);
    }
    await shot(page, 'colonies-phone');
    await row.getByRole('button', { name: /^Show details for / }).click();
    await expectNoPageOverflow(page);
    await shot(page, 'colonies-expanded-phone');
  });

  test('marks deliberately idle factories as expected until the pilot unmarks them', async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await openColonies(page, { [JITA_IV]: { idleBasics: 2 } });

    const row = page.locator('[data-colony-status="needs-look"]');
    await expect(row).toHaveCount(1);
    await row.getByRole('button', { name: /^Show details for / }).click();
    await row.getByRole('button', { name: 'Mark as expected' }).click();

    const marked = page.locator('[data-colony-status]', { hasText: /Idle factories expected/ });
    await expect(marked).toHaveAttribute('data-colony-status', 'healthy');
    await expect(marked.getByText(/idle factories: no input/)).toBeVisible();
    await expectNoPageOverflow(page);
    await shot(page, 'colonies-idle-expected-phone');

    await page.reload();
    await expect(page.locator('[data-colony-status="needs-look"]')).toHaveCount(0, {
      timeout: 20_000,
    });
    const reloaded = page.locator('[data-colony-status]', { hasText: /Idle factories expected/ });
    await reloaded.getByRole('button', { name: /^Show details for / }).click();
    await reloaded.getByRole('button', { name: 'Unmark' }).click();
    await expect(page.locator('[data-colony-status="needs-look"]')).toHaveCount(1);
  });

  test('groups the other characters colonies with their data age and a Switch to action', async ({
    page,
  }) => {
    const ALT_ID = 90000004;
    const ALT_PLANET_ID = 40009998;
    await page.setViewportSize(DESKTOP);
    await signInAndGoto(page, './planetary-industry/colonies');
    await page.evaluate(
      async ({ id, planetId, scopes }) => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open('neocom');
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const fetchedAt = Date.now() - 26 * 3_600_000;
        await new Promise<void>((resolve, reject) => {
          const tx = database.transaction(['characters', 'tokens', 'esiCache'], 'readwrite');
          tx.objectStore('characters').put({
            characterId: id,
            name: 'Vela Arrano',
            ownerHash: 'OWNERHASH4',
            addedAt: Date.now(),
          });
          tx.objectStore('tokens').put({
            characterId: id,
            accessToken: 'alt-access',
            refreshToken: 'fake-refresh',
            expiresAt: Date.now() + 3_600_000,
            scopes,
          });
          tx.objectStore('esiCache').put({
            characterId: id,
            key: 'planets',
            value: [
              {
                solar_system_id: 30000142,
                planet_id: planetId,
                planet_type: 'barren',
                owner_id: id,
                last_update: new Date(fetchedAt).toISOString(),
                upgrade_level: 4,
                num_pins: 1,
              },
            ],
            fetchedAt,
          });
          tx.objectStore('esiCache').put({
            characterId: id,
            key: `planet:${planetId}`,
            value: {
              links: [
                { source_pin_id: 3, destination_pin_id: 1, link_level: 0 },
                { source_pin_id: 3, destination_pin_id: 4, link_level: 0 },
              ],
              routes: [],
              pins: [
                {
                  pin_id: 1,
                  type_id: 2848,
                  latitude: 0,
                  longitude: 0,
                  install_time: new Date(fetchedAt - 30 * 3_600_000).toISOString(),
                  expiry_time: new Date(fetchedAt + 42 * 3_600_000).toISOString(),
                  extractor_details: {
                    heads: Array.from({ length: 6 }, (_, i) => ({
                      head_id: i,
                      latitude: 0,
                      longitude: 0,
                    })),
                    product_type_id: 2267,
                    qty_per_cycle: 6000,
                    cycle_time: 1800,
                  },
                },
                { pin_id: 3, type_id: 2256, latitude: 0.9, longitude: 0.5 },
                { pin_id: 4, type_id: 2469, latitude: 1.2, longitude: 0.5 },
              ],
            },
            fetchedAt,
          });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
        database.close();
      },
      { id: ALT_ID, planetId: ALT_PLANET_ID, scopes: [...SCOPES] }
    );
    await page.route(`https://esi.evetech.net/characters/${ALT_ID}/**`, (route) =>
      route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
    );
    await mockPlannerColonies(page, withVariants(DAILY));
    await mockHubPrices(page);
    await page.goto('./planetary-industry/colonies');
    await expect(page.locator('[data-colony-status]')).toHaveCount(4, { timeout: 20_000 });

    await page.getByRole('button', { name: /show \d+ alt/i }).click();
    await expect(page.locator('[data-colony-status]')).toHaveCount(5);
    await expect(page.getByText('Includes your other characters')).toBeVisible();
    const group = page.locator('[data-character-group-header]', {
      has: page.getByRole('button', { name: 'Switch to Vela Arrano' }),
    });
    await expect(group.locator('time')).toBeVisible();
    await expect(page.getByText(/Updated 1d ago/)).toBeVisible();
    await expect(group.getByText(/Makes ~/)).toBeVisible();
    await expect(group.getByText('not in your plan')).toBeVisible();
    await shot(page, 'colonies-alts-desk');
    await page.setViewportSize(PHONE);
    await expectNoPageOverflow(page);
    await shot(page, 'colonies-alts-phone');
  });

  test('says what the tab is for when there are no colonies, and points at Plan', async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await signInAndGoto(page, './planetary-industry/colonies');
    await page.route('https://esi.evetech.net/characters/*/planets**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
    );
    await page.goto('./planetary-industry/colonies');
    await expect(page.getByText('No colonies yet').first()).toBeVisible({ timeout: 20_000 });
    await shot(page, 'colonies-none-desk');
    await page.getByRole('link', { name: /Find the best thing to build/ }).click();
    await expect(page).toHaveURL(/\/planetary-industry\/plan/);
  });
});
