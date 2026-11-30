import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../../recorder';
import { DEFAULT_OVERVIEW, openWorld } from '../world';
import { installLoweredSkills } from '../mocks/D4-skills';
import { pasteText, runTake, type TakeContext } from '../mocks/D4-kit';
import {
  BLUEPRINTS, DSCAN, INVENTORY, LOCAL_1, LOCAL_2, LOWERED, SKILLS, SURVEY,
  installC3Local, installSurveyStub,
} from '../mocks/CL-c3';

test.setTimeout(1_800_000);
const OUT = `${process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/clips'}/C3`;
const FIT = readFileSync(new URL('../mocks/D4-drake.eft', import.meta.url), 'utf8');
const MACK = readFileSync(new URL('../mocks/CL-mack.eft', import.meta.url), 'utf8');
const ONLY = process.env.C3_ONLY?.split(',');
const want = (beat: string) => ONLY === undefined || ONLY.includes(beat);

async function settled(page: Page, ms = 2000) {
  for (const text of [/Loading zKillboard/i, /Looking up/i, /Loading…/i, /^Checking$/i, /Checking what fits/i, /Checking /i])
    await page.getByText(text).first().waitFor({ state: 'detached', timeout: 60_000 }).catch(() => undefined);
  await page.waitForTimeout(ms);
}

async function toOverview(page: Page) {
  await page.getByRole('navigation').getByRole('link', { name: 'Overview', exact: true }).first().click();
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(3000);
  await placePointer(page, 1000, 560);
}

async function forgetScans(page: Page) {
  await page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('settings', 'readwrite');
      tx.objectStore('settings').delete('local.lastPaste');
      tx.objectStore('settings').delete('dscan.lastScan');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  });
}

async function startOn(t: TakeContext) {
  t.mark('calm-page', 'Calm page, cursor at rest');
  await t.hoverPoint(1010, 565, 600);
  await t.hold(800);
}

test('C3 paste anything', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openWorld(page, './overview', {
    warm: false,
    overview: DEFAULT_OVERVIEW.filter((w) => w.kind !== 'netWorth'),
    before: async (p) => {
      await installC3Local(p);
      await installSurveyStub(p);
      await installLoweredSkills(p, ONLY?.length === 1 && ONLY[0] === 'fit-mack' ? { ...LOWERED, 'Mining Barge': 5, Exhumers: 5, 'Mining Upgrades': 5, 'Ice Harvesting': 5, Mining: 5, Astrogeology: 5 } : LOWERED);
    },
  });
  await page.getByText('Arden Kessil').first().waitFor();
  await page.waitForTimeout(6000);

  await pasteText(page, FIT);
  await page.getByText('Over by').or(page.getByText('Halcyon Drake Brawl')).first().waitFor({ timeout: 60_000 });
  await settled(page, 8000);
  await toOverview(page);
  await pasteText(page, MACK);
  await page.getByText('Ice Belt Mack').first().waitFor({ timeout: 60_000 });
  await settled(page, 8000);
  await toOverview(page);
  await pasteText(page, INVENTORY);
  await page.getByText('Compressed Coesite').first().waitFor({ timeout: 60_000 });
  await settled(page, 6000);
  await toOverview(page);
  await pasteText(page, LOCAL_2.join('\n'));
  await page.getByText('Garrick Dunmore').first().waitFor({ timeout: 90_000 });
  await settled(page, 4000);
  await page.getByRole('button', { name: /^organization$/i }).click();
  await settled(page, 3000);
  await page.getByRole('button', { name: /^kills$/i }).click();
  await toOverview(page);
  await pasteText(page, DSCAN);
  await page.getByText(/Watch these/i).first().waitFor({ timeout: 60_000 });
  await settled(page, 4000);
  await forgetScans(page);
  await toOverview(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Mining', exact: true }).first().click();
  await page.getByRole('link', { name: 'Survey', exact: true }).first().click();
  await page.getByText(/Paste a Survey Scanner copy/i).first().waitFor();
  await settled(page, 3000);
  await toOverview(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Industry', exact: true }).first().click();
  await page.waitForTimeout(6000);
  await toOverview(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Skills', exact: true }).first().click();
  await page.waitForTimeout(6000);
  await toOverview(page);

  if (want('fit')) {
    await runTake(page, `${OUT}/fit`, async (t) => {
      await startOn(t);
      t.mark('paste', 'EFT fit pasted on the Overview');
      await pasteText(page, FIT);
      await page.getByText('Halcyon Drake Brawl').first().waitFor({ timeout: 30_000 });
      await settled(page, 1200);
      t.mark('result', 'Fittings opens with Halcyon Drake Brawl');
      await t.hold(1500);
      t.mark('glide-ring', 'Glide over the fitted ship ring');
      await t.hoverPoint(1110, 480, 1100);
      await t.hold(1500);
      t.mark('glide-stats', 'Glide to the CPU and powergrid readout');
      await t.hover(page.getByText('CPU', { exact: true }).first(), 1000);
      await t.hold(2200);
    });
    await toOverview(page);
  }

  if (want('fit-mack')) {
    await runTake(page, `${OUT}/fit-mack`, async (t) => {
      await startOn(t);
      t.mark('paste', 'Mackinaw EFT fit pasted on the Overview');
      await pasteText(page, MACK);
      await page.getByText('Ice Belt Mack').first().waitFor({ timeout: 30_000 });
      await settled(page, 1200);
      t.mark('result', 'Fittings opens with Ice Belt Mack');
      await t.hold(1500);
      t.mark('glide-ring', 'Glide over the fitted ship ring');
      await t.hoverPoint(1110, 480, 1100);
      await t.hold(1500);
      t.mark('glide-stats', 'Glide to the CPU and powergrid readout');
      await t.hover(page.getByText('CPU', { exact: true }).first(), 1000);
      await t.hold(2200);
    });
    await toOverview(page);
  }

  if (want('inventory')) {
    await runTake(page, `${OUT}/inventory`, async (t) => {
      await startOn(t);
      t.mark('paste', 'Inventory lines pasted on the Overview');
      await pasteText(page, INVENTORY);
      await page.getByText('Compressed Coesite').first().waitFor({ timeout: 30_000 });
      await settled(page, 1500);
      t.mark('result', 'Market > Appraisal, priced');
      await t.hold(1500);
      t.mark('glide-totals', 'Glide across Buy, Split, Sell totals');
      await t.hover(page.getByText('What buy orders pay'), 1000);
      await t.hold(700);
      await t.hover(page.getByText('Halfway between buy and sell'), 800);
      await t.hold(700);
      await t.hover(page.getByText('What sell orders ask'), 800);
      await t.hold(900);
      t.mark('glide-rows', 'Glide down the priced rows (moon ore, datacore)');
      await t.hover(page.getByText('Compressed Coesite').first(), 1000);
      await t.hold(900);
      await t.scroll(300);
      await t.hold(2000);
    });
    await toOverview(page);
  }

  if (want('local')) {
    await forgetScans(page);
    await runTake(page, `${OUT}/local`, async (t) => {
      await startOn(t);
      t.mark('paste', '14 Local names pasted');
      await pasteText(page, LOCAL_1.join('\n'));
      await page.getByText('Rook Adaire').first().waitFor({ timeout: 60_000 });
      await settled(page, 1500);
      t.mark('result', 'Pilot Lookup opens, pilots with recent kills');
      await t.hold(2200);
      t.mark('group-click', 'Click Group by Organization');
      await t.click(page.getByRole('button', { name: /^organization$/i }), 1000);
      await settled(page, 1500);
      t.mark('result-grouped', 'Pilots grouped by alliance and corporation');
      await t.hold(1500);
      t.mark('glide-groups', 'Glide over the groups');
      await t.hover(page.getByText('Black Ledger Reavers').first(), 1000);
      await t.hold(1300);
      await t.hover(page.getByText('Deepcut Mining Cooperative').first(), 1000);
      await t.hold(1300);
      await t.hover(page.getByText('Lowmarch Freight Union').first(), 1000);
      await t.hold(1300);
      t.mark('paste-2', 'Second Local pasted, two names added');
      await pasteText(page, LOCAL_2.join('\n'));
      await page.getByText(/new since last paste/i).first().waitFor({ timeout: 60_000 });
      await settled(page, 1500);
      t.mark('result-new', '"2 new since last paste" and New tags');
      await t.hover(page.getByText(/new since last paste/i).first(), 1000);
      await t.hold(1800);
      t.mark('glide-new', 'Glide to the New tag');
      await t.hover(page.getByText('New', { exact: true }).first(), 1000);
      await t.hold(2200);
    });
    await page.getByRole('button', { name: /^kills$/i }).click();
    await toOverview(page);
  }

  if (want('dscan')) {
    await forgetScans(page);
    await runTake(page, `${OUT}/dscan`, async (t) => {
      await startOn(t);
      t.mark('paste', 'D-Scan pasted');
      await pasteText(page, DSCAN);
      await page.getByText(/Watch these/i).first().waitFor({ timeout: 60_000 });
      await settled(page, 1500);
      t.mark('result', 'Danger read: Watch, 4 ships can hurt you');
      await t.hold(2200);
      t.mark('glide-watch', 'Glide to Watch these, most dangerous first (Catalyst, Tornado)');
      await t.hover(page.getByText(/Watch these, most dangerous first/i).first(), 1000);
      await t.hold(1500);
      await t.hover(page.getByText('Tornado', { exact: true }).first(), 900);
      await t.hold(1300);
      t.mark('glide-leave', 'Glide to Leave or re-check if');
      await t.hover(page.getByText(/Leave or re-check if/i).first(), 1000);
      await t.hold(2500);
    });
    await toOverview(page);
  }

  if (want('survey')) {
    await runTake(page, `${OUT}/survey`, async (t) => {
      await startOn(t);
      t.mark('paste', 'Survey scan rows pasted');
      await pasteText(page, SURVEY);
      await page.getByText('Left of each ore', { exact: false }).first().waitFor({ timeout: 30_000 });
      await settled(page, 1500);
      t.mark('result', 'Mining > Survey shows the new Mining Survey');
      await t.hold(2000);
      t.mark('glide-survey', 'Glide over the survey header and ores');
      await t.hover(page.getByText('Mining Survey', { exact: false }).first(), 1000);
      await t.hold(1200);
      await t.hover(page.getByText('Brimful Zeolites').first(), 1000);
      await t.hold(2500);
    });
    await toOverview(page);
  }

  if (want('blueprints')) {
    await runTake(page, `${OUT}/blueprints`, async (t) => {
      await startOn(t);
      t.mark('paste', 'Blueprint list pasted');
      await pasteText(page, BLUEPRINTS);
      await page.getByText('Plans in this group', { exact: false }).first().waitFor({ timeout: 60_000 });
      await settled(page, 2500);
      t.mark('result', 'Industry: Pasted blueprints build group of plans');
      await t.hold(2000);
      t.mark('glide-plans', 'Glide over the plans in the group');
      await t.hover(page.getByText('Large Shield Extender II', { exact: true }).first(), 1000);
      await t.hold(1000);
      await t.hover(page.getByText('Ballistic Control System II', { exact: true }).first(), 900);
      await t.hold(2500);
    });
    await toOverview(page);
  }

  if (want('skills')) {
    await runTake(page, `${OUT}/skills`, async (t) => {
      await startOn(t);
      t.mark('paste', '25-line skill queue pasted');
      await pasteText(page, SKILLS);
      await page.getByText(/Added 25 skill/i).first().waitFor({ timeout: 60_000 });
      await settled(page, 2000);
      t.mark('result', 'Skills planner with the 25 skills and training time');
      await t.hold(2000);
      t.mark('glide-plan', 'Glide over training time and the entries');
      await t.hover(page.getByText('Training time', { exact: false }).first(), 1000);
      await t.hold(1300);
      await t.hover(page.getByText('Mining Director', { exact: true }).first(), 1000);
      await t.hold(2500);
    });
    await toOverview(page);
  }

  if (want('goto-back')) {
    await runTake(page, `${OUT}/goto-back`, async (t) => {
      await startOn(t);
      t.mark('open-goto', 'Ctrl K opens Go to');
      await page.keyboard.press('Control+k');
      const input = page.getByRole('dialog').getByRole('combobox').first();
      await input.waitFor();
      await t.hold(1200);
      t.mark('paste', 'Multi-line item list pasted into Go to');
      await input.evaluate((el, text) => {
        const data = new DataTransfer();
        data.setData('text/plain', text);
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, INVENTORY);
      await page.getByText('Compressed Coesite').first().waitFor({ timeout: 30_000 });
      await settled(page, 1500);
      t.mark('result', 'Routed to Market > Appraisal, priced');
      await t.hold(2500);
      t.mark('back', 'Browser Back (Alt+Left)');
      await page.goBack();
      await page.getByText('Arden Kessil').first().waitFor();
      await page.waitForTimeout(1500);
      t.mark('result-back', 'Back on the Overview where it started');
      await t.hold(2500);
    });
  }
});
