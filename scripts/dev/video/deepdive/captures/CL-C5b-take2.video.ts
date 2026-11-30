import { test, type Page } from '@playwright/test';
import { glideTo, hideSandboxNoise, placePointer, startRecording } from '../../recorder';
import { openWorld } from '../world';
import { hold, Marks, pointAt, pressOn } from '../mocks/D5-kit';
import { installC5bStandings, installNpcNames, installNpcPublicInfo, installUniqueContacts } from '../mocks/CL-c5b';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/clips';

async function setup(page: Page) {
  await hideSandboxNoise(page);
  await openWorld(page, './contacts', {
    warm: false,
    before: async (p) => {
      await installC5bStandings(p);
      await installUniqueContacts(p);
      await installNpcNames(p);
      await installNpcPublicInfo(p);
    },
  });
  await page.getByText('Aria Vance').first().waitFor();
  await page.waitForTimeout(2500);
  await page.getByRole('tab', { name: 'NPC Standings' }).click();
  await page.getByText('State War Academy').first().waitFor();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /columns/i }).first().click();
  await page.screenshot({ path: `${OUT}/C5b/columns-take2.png` });
  await page.getByRole('menuitemcheckbox', { name: 'Base' }).or(page.getByRole('checkbox', { name: 'Base' })).first().click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await page.getByText('Caldari Navy', { exact: true }).first().click();
  await page.getByText('Level 4 needs').waitFor();
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: /close/i }).last().click().catch(() => page.keyboard.press('Escape'));
  await page.waitForTimeout(800);
  await page.getByRole('tab', { name: 'Contacts', exact: true }).click();
  await page.waitForTimeout(1500);
}

test('C5b read your NPC standings', async ({ page }) => {
  await setup(page);
  await placePointer(page, 1100, 700);
  const dir = `${OUT}/C5b/take2`;
  const rec = await startRecording(page, dir);
  const marks = new Marks();
  await page.waitForTimeout(2000);
  marks.mark('contacts', 'Contacts page, Arden');
  await hold(page, 1.5);
  marks.anchor();
  marks.mark('open-npc-standings', 'Open NPC Standings tab');
  await pressOn(page, page.getByRole('tab', { name: 'NPC Standings' }), 1000);
  await page.getByText('State War Academy').first().waitFor();
  await page.waitForTimeout(1500);
  marks.mark('standings-table', 'NPC standings table: Base, Standing, Access, Jumps, Fees');
  const head = (name: RegExp) => page.getByRole('columnheader', { name }).first().locator('button').last();
  await hold(page, 1);
  marks.mark('base-header', 'Base header tooltip');
  await pointAt(page, head(/^Base/), 900);
  await hold(page, 3);
  marks.mark('standing-header', 'Standing header tooltip');
  await pointAt(page, head(/^Standing/), 900);
  await hold(page, 2.8);
  marks.mark('access-column', 'Access column: Needs 5.00 / L3 / Open');
  await pointAt(page, head(/^Access/), 900);
  await hold(page, 2.6);
  await pointAt(page, page.getByText('Needs 5.00').first(), 900);
  await hold(page, 1.8);
  marks.mark('open-navy', 'Open Caldari Navy');
  await pressOn(page, page.getByText('Caldari Navy', { exact: true }).first(), 1000);
  await page.getByText('Level 4 needs').waitFor();
  await page.waitForTimeout(1500);
  marks.mark('your-standing', 'Your standing 4.72 / 4.88; Agent access: Level 4 needs 5.00: 0.12 more');
  await pointAt(page, page.getByText('Level 4 needs'), 900);
  await hold(page, 2.2);
  marks.mark('agents', 'agents and where they are');
  await pointAt(page, page.getByText('Kunken Pis').first(), 900);
  await hold(page, 1.5);
  marks.mark('lp-store', 'Open LP store link');
  const lp = page.getByRole('link', { name: /LP store/i }).or(page.getByRole('button', { name: /LP store/i })).first();
  await lp.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await pointAt(page, lp, 900);
  await hold(page, 1.6);
  marks.mark('broker-fee-note', 'At their stations: broker fee uses base standings');
  const fee = page.getByText(/Broker fee uses your base/);
  await fee.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await pointAt(page, fee, 900);
  await hold(page, 2.6);
  marks.mark('close', 'close the dialog');
  await pressOn(page, page.getByRole('button', { name: /close/i }).last(), 900);
  await page.waitForTimeout(1200);
  await hold(page, 2);
  const out = await rec.stop();
  marks.write(dir);
  console.log(`C5b ${out.frames} frames ${out.seconds.toFixed(1)}s`);
});
