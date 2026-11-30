import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise } from '../../recorder';
import { DEFAULT_OVERVIEW, openWorld } from '../world';
import { installLoweredSkills } from '../mocks/D4-skills';
import { pasteText } from '../mocks/D4-kit';
import { installSurveyStub, BLUEPRINTS, DSCAN, INVENTORY, installC3Local, LOCAL_1, LOCAL_2, SKILLS, SURVEY } from '../mocks/CL-c3';

test.setTimeout(900_000);
const LOWERED: Record<string, number> = { 'Fleet Command': 2, 'Mining Director': 3, 'Mining Foreman': 4, Exhumers: 3, 'Mining Upgrades': 4, Astrogeology: 4, 'Ice Harvesting': 4, 'Gas Cloud Harvesting': 3, 'Industrial Command Ships': 3, 'Mining Barge': 4, 'Mining Frigate': 3, Leadership: 4, 'Wing Command': 2, 'Armored Command': 4, 'Information Command': 3, 'Shield Management': 4, 'Spaceship Command': 4, Reprocessing: 4, 'Reprocessing Efficiency': 3, 'Scrapmetal Processing': 3, Science: 4, 'Laboratory Operation': 3, 'Mass Production': 3, 'Advanced Mass Production': 2, 'Advanced Industry': 4 };
const OUT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/clips/smoke';
mkdirSync(OUT, { recursive: true });
const FIT = readFileSync(new URL('../mocks/D4-drake.eft', import.meta.url), 'utf8');
const shot = async (page: Page, name: string, ms = 4000) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${OUT}/C3-${name}.png` });
};

test('C3 smoke', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    warm: false,
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
    before: async (p) => {
      await installC3Local(p);
      await installSurveyStub(p);
      await installLoweredSkills(p, LOWERED);
    },
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await shot(page, '0-overview', 6000);
  const back = async () => {
    await page.goto('./overview');
    await page.getByText('Arden Kessil').first().waitFor();
    await page.waitForTimeout(2500);
  };
  await pasteText(page, FIT);
  await shot(page, '1-fit', 15000);
  await back();
  await pasteText(page, FIT);
  await shot(page, '1b-fit-second', 3000);
  await back();
  await pasteText(page, INVENTORY);
  await shot(page, '2-inventory', 8000);
  await back();
  await pasteText(page, LOCAL_1.join('\n'));
  await shot(page, '3-local', 10000);
  await pasteText(page, LOCAL_2.join('\n'));
  await shot(page, '3b-local-new', 10000);
  await back();
  await pasteText(page, DSCAN);
  await shot(page, '4-dscan', 10000);
  await page.evaluate(() => window.scrollTo(0, 600));
  await shot(page, '4b-dscan-lower', 1500);
  await back();
  await pasteText(page, SURVEY);
  await shot(page, '5-survey', 6000);
  await back();
  await pasteText(page, BLUEPRINTS);
  await shot(page, '6-blueprints', 6000);
  await back();
  await pasteText(page, SKILLS);
  await shot(page, '7-skills', 6000);
});
