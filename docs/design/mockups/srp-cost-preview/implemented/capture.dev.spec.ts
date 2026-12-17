import type { Page } from '@playwright/test';
import { test, expect } from './support/testBase';
import { signInAndGoto } from './support/authSeed';
import { CHARACTER_ID, CORPORATION_ID, SCOPES } from './support/fixtureData';
import { scopesForGroup } from '../src/esi/scopes';
import type {
  setSrpBackendOverride,
  setSrpDoctrineBackendOverride,
} from '../src/features/corp/srpBackendOverride';
import type { setSrpOfficerBackendOverride } from '../src/features/corp/srpBackendOverride';
import type { createDoctrineFixture, createSrpFixture } from '../src/storybook/srpFixture';
import type { createSrpOfficerFixture } from '../src/storybook/srpOfficerFixture';
import type { db } from '../src/db';

async function openSettings(page: Page, mode: 'loaded' | 'empty' | 'down'): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (path === `/characters/${CHARACTER_ID}/roles`) return json({ roles: ['Director'] });
    if (path === `/corporations/${CORPORATION_ID}/`)
      return json({ name: 'Sample Corp', ceo_id: 1, member_count: 40, tax_rate: 0.1 });
    if (path.startsWith(`/corporations/${CORPORATION_ID}/`)) return json([]);
    await route.fallback();
  });
  await page.route('https://zkillboard.com/api/losses/corporationID/**', async (route) => {
    if (mode === 'down') return route.fulfill({ status: 500, body: '[]' });
    if (mode === 'empty')
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    const ships = [587, 626, 24702, 17738, 11993, 24702, 670, 587, 626, 24702];
    const now = Date.now();
    const rows = ships.flatMap((ship, i) =>
      Array.from({ length: 6 }, (_, j) => ({
        killmail_id: 9_000_000 + i * 10 + j,
        killmail_time: new Date(now - (i * 6 + j + 1) * 86_400_000 * 0.45).toISOString(),
        solar_system_id: 30000142,
        victim: { ship_type_id: ship, character_id: 1, corporation_id: CORPORATION_ID, items: [] },
        zkb: { hash: 'h', totalValue: ship === 670 ? 20_000 : 12_000_000 + i * 31_000_000 },
      }))
    );
    const page = Number(
      route
        .request()
        .url()
        .match(/page\/(\d+)/)?.[1] ?? 1
    );
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(page === 1 ? rows : []),
    });
  });
  await signInAndGoto(page, './settings', [...SCOPES, ...scopesForGroup('corp')]);
  await expect(page.locator('main')).toBeVisible();
  const seeded = await page.evaluate(
    async ({ characterId, corporationId }) => {
      const urls = {
        db: '/src/db/index.ts',
        srp: '/src/features/corp/srpBackendOverride.ts',
        officer: '/src/features/corp/srpBackendOverride.ts',
        srpFixture: '/src/storybook/srpFixture.ts',
        officerFixture: '/src/storybook/srpOfficerFixture.ts',
      };
      const srp = (await import(urls.srp)) as {
        setSrpBackendOverride: typeof setSrpBackendOverride;
      };
      const officer = (await import(urls.officer)) as {
        setSrpOfficerBackendOverride: typeof setSrpOfficerBackendOverride;
      };
      const srpFixture = (await import(urls.srpFixture)) as {
        createSrpFixture: typeof createSrpFixture;
        createDoctrineFixture: typeof createDoctrineFixture;
      };
      const doctrine = (await import(urls.srp)) as {
        setSrpDoctrineBackendOverride: typeof setSrpDoctrineBackendOverride;
      };
      const officerFixture = (await import(urls.officerFixture)) as {
        createSrpOfficerFixture: typeof createSrpOfficerFixture;
      };
      doctrine.setSrpDoctrineBackendOverride(srpFixture.createDoctrineFixture('sample'));
      const store = (await import(urls.db)) as { db: typeof db };
      const updated = await store.db.characters.update(characterId, { corporationId });
      const backend = srpFixture.createSrpFixture('director', 'configured');
      const verify = backend.verify;
      srp.setSrpBackendOverride({ ...backend, verify: () => ({ ...verify(), corporationId }) });
      officer.setSrpOfficerBackendOverride(officerFixture.createSrpOfficerFixture('queue'));
      window.history.pushState(null, '', '/corp/srp/settings');
      window.dispatchEvent(new PopStateEvent('popstate'));
      return updated;
    },
    { characterId: CHARACTER_ID, corporationId: CORPORATION_ID }
  );
  expect(seeded, 'pilot row seeded with a corporation').toBe(1);
}

for (const mode of ['loaded', 'empty', 'down'] as const) {
  for (const [name, width, height] of [
    ['desktop', 1440, 1400],
    ['mobile', 390, 844],
  ] as const) {
    test(`cost preview ${mode} ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openSettings(page, mode);
      const panel = page.locator('section', { hasText: 'Cost preview' }).last();
      const ready = {
        loaded: 'Current settings',
        empty: 'No ship losses in this window.',
        down: "Couldn't read corp losses from zKillboard",
      }[mode];
      await expect(panel.getByText(ready)).toBeVisible({ timeout: 20_000 });
      await panel.scrollIntoViewIfNeeded();
      await panel.screenshot({ path: `${process.env.SHOT_DIR}/cost-preview-${mode}-${name}.png` });
    });
  }
}
