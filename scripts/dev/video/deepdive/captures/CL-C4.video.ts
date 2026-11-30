import { test, type Page } from '@playwright/test';
import { clickHere, glideTo, glideToPoint, hideSandboxNoise, placePointer, startRecording } from '../../recorder';
import { openWorld } from '../world';
import { hold, Marks, pointAt } from '../mocks/D5-kit';
import { dragTo } from '../mocks/D-common';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/clips';
const BOARD = [
  { kind: 'training', size: 'M' as const },
  { kind: 'wallet', size: 'M' as const },
  { kind: 'orders', size: 'M' as const },
  { kind: 'location', size: 'S' as const },
  { kind: 'industry', size: 'M' as const },
  { kind: 'comingUp', size: 'M' as const },
  { kind: 'mail', size: 'M' as const },
];

async function press(page: Page, target: ReturnType<Page['locator']>, ms = 800) {
  await glideTo(page, target, Math.min(ms, 700));
  await page.waitForTimeout(260);
  await clickHere(page);
}

async function setup(page: Page) {
  await hideSandboxNoise(page);
  await openWorld(page, './overview', { overview: BOARD, warm: false });
  await page.getByText('Rapid Firing').first().waitFor();
  await page.waitForTimeout(4000);
  await page.getByRole('button', { name: 'Customize' }).last().click();
  await page.getByRole('button', { name: /Add widget/ }).click();
  await page.getByPlaceholder('Search widgets').waitFor();
  await page.waitForTimeout(3000);
  await page.getByPlaceholder('Search widgets').fill('flow');
  await page.waitForTimeout(1500);
  await page.getByPlaceholder('Search widgets').fill('');
  await page.getByRole('button', { name: 'Done' }).last().click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Customize' }).last().click();
  await page.getByRole('button', { name: 'Start from a role' }).click();
  await page.getByRole('button', { name: 'Trader', exact: true }).click();
  await page.getByRole('button', { name: 'Industrialist', exact: true }).click();
  await page.getByRole('button', { name: 'Build my Overview' }).click();
  await page.waitForTimeout(15000);
  await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await page.waitForTimeout(3000);
  await page.mouse.move(1200, 800);
}

test('C4 build your Overview', async ({ page }) => {
  await setup(page);
  await placePointer(page, 1200, 800);
  const dir = `${OUT}/C4/take2`;
  const rec = await startRecording(page, dir);
  const marks = new Marks();
  await page.waitForTimeout(2000);
  marks.mark('overview', 'Overview home screen, Arden, a board of seven widgets');
  await hold(page, 1.2);
  marks.anchor();
  await glideToPoint(page, 1200, 800, 300);
  marks.mark('customize', 'press Customize');
  await press(page, page.getByRole('button', { name: 'Customize' }).last(), 1000);
  await page.getByRole('button', { name: /Add widget/ }).waitFor();
  await page.waitForTimeout(500);
  marks.mark('add-widget', 'Add widget');
  await press(page, page.getByRole('button', { name: /Add widget/ }), 900);
  await page.getByPlaceholder('Search widgets').waitFor();
  await page.waitForTimeout(900);
  marks.mark('gallery', 'the Gallery: every card a live preview with your own data');
  await hold(page, 1.0);
  const chips = page.getByRole('button', { name: /^(Money|Market and hauling|Industry and mining)/ });
  marks.mark('group-chips', 'glide over the group chips');
  for (const name of [/^Money/, /^Market and hauling/, /^Industry and mining/]) {
    await pointAt(page, page.getByRole('button', { name }).first(), 500);
    await page.waitForTimeout(120);
  }
  void chips;
  marks.mark('search', 'type a search');
  await press(page, page.getByPlaceholder('Search widgets'), 800);
  await page.keyboard.type('flow', { delay: 90 });
  await page.waitForTimeout(900);
  marks.mark('add-wallet-flow', 'Add Wallet flow');
  await press(page, page.getByRole('button', { name: /^Add Wallet flow/ }), 800);
  await page.waitForTimeout(700);
  marks.mark('added', 'Added flash');
  await hold(page, 0.9);
  await press(page, page.getByRole('button', { name: 'Done' }).last(), 800);
  await page.waitForTimeout(900);
  marks.mark('on-board', 'Wallet flow on the board; 8 of 30 widgets');
  await pointAt(page, page.getByText(/of 30 widgets/), 700);
  await hold(page, 0.9);
  marks.mark('widget-menu', "the widget's menu: Show, View, Characters, Range");
  const settings = page.getByRole('button', { name: 'Settings for Wallet flow' });
  const pick = async (name: string) => {
    if (!(await page.getByRole('menu').count())) await press(page, settings, 800);
    await page.getByRole('menu').first().waitFor();
    await page.waitForTimeout(350);
    const item = page.getByRole('menuitemradio', { name, exact: true }).or(page.getByRole('menuitem', { name, exact: true })).or(page.getByRole('menuitemcheckbox', { name, exact: true })).first();
    await press(page, item, 700);
    await page.waitForTimeout(600);
  };
  await pick('This character');
  marks.mark('view', 'View: Number, Chart, Table');
  await pick('Table');
  marks.mark('range', 'Range');
  if (await page.getByRole('menu').count()) await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  marks.mark('drag', 'drag Wallet flow earlier');
  const handle = page.getByRole('button', { name: /^Move Wallet flow$/ });
  await glideTo(page, handle, 700);
  await page.waitForTimeout(250);
  const target = (await page.getByRole('button', { name: /^Move Location and ship$/ }).boundingBox())!;
  await dragTo(page, target.x + 40, target.y + 20, 1000);
  await page.waitForTimeout(1100);
  marks.mark('size', 'pick a size: L');
  const sizeL = page.getByRole('group', { name: /Size of Wallet flow/ }).getByRole('button', { name: 'L', exact: true });
  await press(page, sizeL, 700);
  await page.waitForTimeout(1000);
  marks.mark('done', 'Done keeps the changes');
  await press(page, page.getByRole('button', { name: 'Done', exact: true }).last(), 900);
  await page.waitForTimeout(900);
  marks.mark('customize-again', 'Customize again, Start from a role');
  await press(page, page.getByRole('button', { name: 'Customize' }).last(), 900);
  await page.waitForTimeout(400);
  await press(page, page.getByRole('button', { name: 'Start from a role' }), 700);
  await page.waitForTimeout(600);
  marks.mark('roles', 'Start from a role: pick Trader and Industrialist');
  await press(page, page.getByRole('button', { name: 'Trader', exact: true }).or(page.getByText('Trader', { exact: true })).first(), 800);
  await page.waitForTimeout(250);
  await press(page, page.getByRole('button', { name: 'Industrialist', exact: true }).or(page.getByText('Industrialist', { exact: true })).first(), 700);
  await page.waitForTimeout(600);
  marks.mark('build', 'Build my Overview');
  await press(page, page.getByRole('button', { name: 'Build my Overview' }), 800);
  await page.waitForTimeout(900);
  marks.mark('remove-empty', 'remove the widgets that have nothing to show yet');
  for (const title of ['Structures', 'Profit', 'Net worth', 'Market stock', 'Price watch']) {
    const rm = page.getByRole('button', { name: `Remove ${title}`, exact: true });
    await rm.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    await press(page, rm, 350);
    await page.waitForTimeout(220);
  }
  await page.getByRole('button', { name: /Data updated/ }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  marks.mark('done-final', 'Done');
  await press(page, page.getByRole('button', { name: 'Done', exact: true }).last(), 900);
  await page.mouse.move(1200, 900);
  await page.waitForTimeout(1800);
  marks.mark('new-board', 'the new board');
  await hold(page, 1.8);
  const out = await rec.stop();
  marks.write(dir);
  console.log(`C4 ${out.frames} frames ${out.seconds.toFixed(1)}s`);
});
