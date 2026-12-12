import { test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { pasteText } from '../kit/paste';
import { ARDEN } from '../world/cast';
import { DEFAULT_OVERVIEW, openWorld } from '../world/world';
import { DRAKE_FIT } from '../scenes/v2-fit-to-undock/data';
import { openV2 } from '../scenes/v2-fit-to-undock/world';
import { openRatting, type ShotWidget } from '../scenes/t7195-ratting/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7365-shots';
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 960 };
const PHONE = { width: 390, height: 844 };

const watch = (page: Page) => page.on('pageerror', (e) => console.log('PAGEERROR', e.message));

async function snap(target: Locator, file: string) {
  await target.scrollIntoViewIfNeeded();
  await target.page().waitForTimeout(400);
  await target.screenshot({ path: `${OUT}/${file}.png`, scale: 'css' });
}

const shot = (page: Page, file: string) =>
  page.screenshot({ path: `${OUT}/${file}.png`, scale: 'css' });

async function failCompares(page: Page) {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    let sent = 0;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...rest: never[]) {
      const request = message as { id?: number; kind?: string } | null;
      const failing = (window as unknown as { failCompares?: boolean }).failCompares;
      if (failing && typeof request?.id === 'number' && request.kind !== 'cancel' && sent++ % 2) {
        setTimeout(
          () =>
            this.dispatchEvent(
              new MessageEvent('message', { data: { id: request.id, error: 'aborted' } })
            ),
          50
        );
        return;
      }
      return send.call(this, message, ...rest);
    } as typeof Worker.prototype.postMessage;
  });
}

test('variations: failed compares', async ({ page }) => {
  watch(page);
  await page.setViewportSize(DESKTOP);
  await hideSandboxNoise(page);
  await failCompares(page);
  await openV2(page, './overview', {
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(3000);
  await pasteText(page, DRAKE_FIT);
  await page.waitForTimeout(12000);
  for (const frame of page.frames()) {
    await frame.evaluate(() => {
      (window as unknown as { failCompares?: boolean }).failCompares = true;
    });
  }
  const slot = page.getByRole('button', { name: /slots \d+: .*Shield Booster/ }).first();
  await slot.click({ button: 'right' });
  await page
    .getByRole('menuitem', { name: /^Variations/ })
    .first()
    .click();
  await page.getByText('Swap for a variation').first().waitFor({ timeout: 30_000 });
  await page
    .getByText(/Couldn't work out how/)
    .first()
    .waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await shot(page, 'variations-failed-desktop');
  await page
    .getByRole('table', { name: 'Variations' })
    .first()
    .evaluate((table) => {
      let node = table.parentElement;
      while (node && node.scrollWidth <= node.clientWidth) node = node.parentElement;
      if (node) node.scrollLeft = node.scrollWidth;
    });
  await page.waitForTimeout(800);
  await shot(page, 'variations-failed-fits-desktop');
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(2000);
  await shot(page, 'variations-failed-mobile');
});

const SIZES = ['S', 'M', 'L', 'F'] as const;
const VIEWS = ['number', 'chart', 'table'] as const;

test('ratting: failed journal read', async ({ page }) => {
  watch(page);
  await page.setViewportSize(DESKTOP);
  await hideSandboxNoise(page);
  const widgets: ShotWidget[] = VIEWS.flatMap((view) =>
    SIZES.map((size) => ({ size, view, range: 30 as const }))
  );
  await openRatting(page, './overview', widgets, {
    before: async (p) => {
      await p.route(`https://esi.evetech.net/**/characters/${ARDEN.id}/wallet/journal**`, (route) =>
        route.fulfill({
          status: 500,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ error: 'Internal Server Error' }),
        })
      );
    },
  });
  const cards = page.getByRole('region', { name: 'Ratting' });
  await cards.first().getByRole('button', { name: 'Try again' }).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1500);
  for (const [v, view] of VIEWS.entries()) {
    for (const [s, size] of SIZES.entries()) {
      await snap(cards.nth(v * SIZES.length + s), `ratting-failed-${view}-${size}-desktop`);
    }
  }
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(1500);
  await snap(cards.nth(1), 'ratting-failed-mobile');
});

test('move plan: failed read', async ({ page }) => {
  watch(page);
  await page.setViewportSize(DESKTOP);
  await hideSandboxNoise(page);
  await openWorld(page, './assets/move?chars=all', {
    warm: false,
    before: async (p) => {
      await p.route('**/data/types.json*', (route) =>
        route.fulfill({ status: 500, contentType: 'text/plain', body: 'down' })
      );
    },
  });
  await page.getByText('Could not read assets.').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await shot(page, 'moveplan-failed-desktop');
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(1500);
  await shot(page, 'moveplan-failed-mobile');
});
