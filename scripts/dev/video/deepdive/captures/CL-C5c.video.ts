import { test, type Page } from '@playwright/test';
import { glideToPoint, hideSandboxNoise, placePointer, startRecording } from '../../recorder';
import { openWorld } from '../world';
import { hold, Marks, pointAt, pressOn, smoothScroll } from '../mocks/D5-kit';
import { installC5cClones, installC5cImplantPrices } from '../mocks/CL-c5c';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/clips';
const NAMES: [RegExp, string][] = [
  [/Amarr VIII/, 'Perception rig (Amarr)'],
  [/Dodixie 9/, 'Spare in Dodixie'],
  [/Jita 4/, 'Memory set (Jita)'],
];

async function setup(page: Page) {
  await hideSandboxNoise(page);
  await openWorld(page, './clones', {
    warm: false,
    before: async (p) => {
      await installC5cClones(p);
      await installC5cImplantPrices(p);
    },
  });
  await page.getByText('Worth a jump').first().waitFor();
  await page.waitForTimeout(3000);
  for (const [place, name] of NAMES) {
    await page.getByRole('button', { name: new RegExp(`^Rename clone in ${place.source}`) }).first().click();
    await page.getByRole('textbox', { name: 'Clone name' }).fill(name);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
  }
  await page.screenshot({ path: `${OUT}/C5c/named.png` });
  await page.getByRole('tab', { name: 'Best for training' }).or(page.getByRole('button', { name: 'Best for training' })).first().click().catch(() => undefined);
  await page.mouse.move(1100, 700);
  await page.mouse.wheel(0, -2000);
  await page.waitForTimeout(1500);
}

test('C5c pick the clone that trains fastest', async ({ page }) => {
  await setup(page);
  await placePointer(page, 1100, 700);
  const dir = `${OUT}/C5c/take1`;
  const rec = await startRecording(page, dir);
  const marks = new Marks();
  await page.waitForTimeout(2000);
  marks.mark('clones-page', 'Clones page: summary strip, verdict, clone cards');
  await hold(page, 1.2);
  marks.anchor();
  await glideToPoint(page, 1100, 700, 300);
  marks.mark('clone-cards', 'scroll to the clone cards: where each clone is and its implants');
  await smoothScroll(page, 420, 24, 40);
  await hold(page, 1.8);
  marks.mark('cards-with-names', 'named clone cards with implants');
  await smoothScroll(page, -420, 24, 30);
  await page.waitForTimeout(300);
  marks.mark('cooldown', 'Jump cooldown card, 9h59m left');
  await pointAt(page, page.getByText(/Jump cooldown/i).first(), 800);
  await hold(page, 1.5);
  marks.mark('you-are-in', 'You are in: 3 implants, ISK at risk if podded');
  await pointAt(page, page.getByText('You are in').first(), 800);
  await hold(page, 1.8);
  marks.mark('respawn', 'Respawn (home clone)');
  await pointAt(page, page.getByText(/Respawn/i).first(), 800);
  await hold(page, 1.2);
  marks.mark('verdict', 'Worth a jump: finishes your queue 3d 4h sooner');
  await pointAt(page, page.getByText('Worth a jump').first(), 800);
  await hold(page, 2.2);
  marks.mark('verdict-bars', 'Stay in this clone vs Best alternative bars');
  await pointAt(page, page.getByText('Best alternative').first(), 800);
  await hold(page, 2);
  await smoothScroll(page, 400, 24, 35);
  await page.waitForTimeout(400);
  const sort = (name: string) => page.getByRole('tab', { name }).or(page.getByRole('button', { name })).first();
  marks.mark('sort-nearest', 'Sort by: Nearest');
  await pressOn(page, sort('Nearest'), 900);
  await hold(page, 1.7);
  marks.mark('sort-value', 'Sort by: Value');
  await pressOn(page, sort('Value'), 800);
  await hold(page, 1.7);
  marks.mark('sort-training', 'Sort by: Best for training');
  await pressOn(page, sort('Best for training'), 800);
  await hold(page, 1.4);
  marks.mark('rename-pencil', 'hover the rename pencil on a clone card');
  await pointAt(page, page.getByRole('button', { name: /^Rename clone/ }).first(), 900);
  await hold(page, 3);
  const out = await rec.stop();
  marks.write(dir);
  console.log(`C5c ${out.frames} frames ${out.seconds.toFixed(1)}s`);
});
