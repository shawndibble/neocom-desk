/**
 * V6-B · Skills video chapters 8 to 11, one test, four takes back to back on the same page.
 *
 *   VIDEO_OUT=/mnt/project-files/deep-dive-video/captures/V6 npx playwright test \
 *     -c scripts/dev/video/video.config.ts V6-B
 */
import { test, type Page } from '@playwright/test';
import { hideSandboxNoise, placePointer } from '../../recorder';
import { runTake } from '../mocks/D4-kit';
import { openV6 } from '../mocks/V6-skills';

const OUT = process.env.VIDEO_OUT ?? 'test-results/V6';
const STOP = process.env.V6B_STOP ?? 'z';
const SETTLE = 2_000;
const settled = (page: Page) => page.waitForTimeout(SETTLE);

test.afterEach(async ({ page }, info) => {
  if (info.status !== 'passed') await page.screenshot({ path: `${OUT}/V6-B-fail.png` }).catch(() => undefined);
});

test('V6-B skills 8-11', async ({ page }) => {
  test.setTimeout(0);
  await hideSandboxNoise(page);
  await openV6(page, './skills/plans');
  await page.getByText('Optimize queue').first().waitFor({ timeout: 40_000 });
  await page.waitForTimeout(4_000);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const path of ['./skills/certificates', './ships/tree']) {
    await page.goto(path);
    await page.waitForTimeout(7_000);
  }
  await page.goto('./skills/plans');
  await page.getByRole('button', { name: /optimize queue/i }).click();
  await page.waitForURL(/skills\/plans\/.+/, { timeout: 20_000 });
  await page.waitForTimeout(3_000);
  await page.getByText('Gila: fly it').first().click();
  await page.getByText(/Trains first in game/i).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(5_000);
  const nav = async (name: string) => {
    await page.getByRole('link', { name, exact: true }).first().click();
    await page.waitForTimeout(7_000);
  };
  await nav('Certificates');
  await nav('Ships');
  await nav('Tree');
  await nav('Skills');
  await nav('Plans');
  await page.getByText('Gila: fly it').first().click();
  await page.getByText(/Trains first in game/i).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(4_000);
  await placePointer(page, 1000, 520);
  const shot = (name: string) => page.screenshot({ path: `${OUT}/V6-B-${name}.png` });

  await runTake(page, `${OUT}/ch08-details`, async (t) => {
    t.mark('plan', 'Gila: fly it plan, Skills to buy panel on the left');
    await t.hold(2_500);
    const names = page.getByRole('link', { name: /^Gallente Cruiser$/ });
    let target = names.first();
    for (let i = 0; i < (await names.count()); i++) {
      const box = await names.nth(i).boundingBox();
      if (box && box.x > 400) target = names.nth(i);
    }
    t.mark('click-skill', 'Click Gallente Cruiser in the plan');
    await t.click(target);
    const modal = page.locator('dialog[open]');
    await modal.waitFor();
    await settled(page);
    t.mark('modal', 'Skill detail: group, rank, attributes, Add level, Price');
    await t.hold(4_500);
    t.mark('price', 'Price: Buy now at hub, NPC price, Find nearby');
    await t.hover(modal.getByText(/find nearby/i).first());
    await t.hold(4_000);
    t.mark('prereqs', 'Prerequisites');
    await t.hover(modal.getByText(/prerequisites/i).first());
    await t.hold(3_500);
    t.mark('unlocks', 'Unlocks by level');
    await t.hover(modal.getByText(/^unlocks/i).first());
    await t.hold(2_000);
    t.mark('unlock-expand', 'Expand Level 1: the ships it unlocks');
    await t.click(modal.getByText(/^level 1$/i).first());
    await page.waitForTimeout(SETTLE);
    await t.hold(3_500);
    await t.scroll(180);
    await t.hold(2_500);
    t.mark('close', 'Close the modal');
    await t.click(modal.getByRole('button', { name: /close/i }).first());
    await settled(page);
    t.mark('to-buy', 'Skills to buy: 3 books and the total');
    await t.hover(page.getByText('Total cost'));
    await t.hold(3_500);
    t.mark('copy-multibuy', 'Click Copy multibuy list');
    await t.click(page.getByText('Copy multibuy list', { exact: true }).first());
    await page.getByText(/Multibuy list copied/i).first().waitFor();
    await page.waitForTimeout(600);
    t.mark('copied', 'Multibuy list copied');
    await t.hold(4_500);
  });
  await shot('after-ch08');
  if (STOP <= 'ch08') return;

  await runTake(page, `${OUT}/ch09-certificates`, async (t) => {
    t.mark('open-certificates', 'Sidebar: Skills > Certificates');
    await t.click(page.getByRole('link', { name: 'Certificates', exact: true }).first());
    await page.getByText(/needs \d+ skill level/i).first().waitFor({ timeout: 30_000 });
    await settled(page);
    await t.hold(2_000);
    t.mark('sort-open', 'Sort menu');
    await t.click(page.getByRole('combobox', { name: /sort certificates/i }));
    await t.hold(2_000);
    await t.click(page.getByRole('option', { name: /soonest next grade/i }));
    await settled(page);
    t.mark('sorted', 'Sorted by Soonest next grade');
    await t.hold(3_500);
    t.mark('target-plan', 'Adding to picker set to Gila: fly it');
    await t.click(page.getByRole('combobox', { name: /adding to/i }).first());
    await t.hold(1_800);
    await t.click(page.getByRole('option', { name: 'Gila: fly it' }));
    await page.waitForTimeout(SETTLE);
    const row = page.getByText('Jump Drive', { exact: true }).first();
    await row.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    t.mark('jump-drive', 'Jump Drive: Standard needs 1 skill level');
    await t.hover(row);
    await t.hold(3_500);
    const add = page.getByText('Jump Drive', { exact: true }).first().locator('xpath=ancestor::*[.//button[contains(translate(.,"ADTOPLN","adtopln"),"add to plan")]][1]').getByRole('button', { name: /add to plan/i }).first();
    t.mark('add', 'Click Add to plan');
    await t.click(add);
    await page.waitForTimeout(SETTLE);
    t.mark('added', 'Row reads In plan');
    await t.hold(5_000);
  });
  await shot('after-ch09');
  if (STOP <= 'ch09') return;

  await runTake(page, `${OUT}/ch10-mastery`, async (t) => {
    t.mark('open-ships', 'Sidebar: Ships > Tree');
    await t.click(page.getByRole('link', { name: 'Ships', exact: true }).first());
    await page.waitForTimeout(SETTLE);
    await t.click(page.getByRole('link', { name: 'Tree', exact: true }).first());
    await page.waitForTimeout(6_000);
    t.mark('tree', 'Ship Tree with can fly tiles');
    await t.hold(3_500);
    t.mark('search', 'Search Gila');
    await t.click(page.getByPlaceholder(/search hulls/i));
    await t.type('Gila');
    await t.hold(1_500);
    await t.click(page.getByRole('option', { name: /Gila/ }).or(page.getByText('Gila', { exact: true })).first());
    await page.waitForTimeout(3_000);
    t.mark('centred', 'Gila tile centred');
    await t.hold(4_000);
    t.mark('open-gila', 'Click the Gila tile');
    await t.click(page.locator('[data-ship="17715"]').first());
    await page.locator('[role=dialog], dialog, aside').getByText('Skills & Mastery', { exact: false }).first().waitFor();
    await page.waitForTimeout(SETTLE);
    t.mark('gila-info', 'Gila info');
    await t.hold(3_000);
    await t.click(page.getByRole('tab', { name: /skills & mastery/i }));
    await settled(page);
    t.mark('mastery', 'Skills & Mastery tiers');
    await t.hold(3_500);
    t.mark('show-missing', 'Show missing');
    await t.click(page.getByRole('button', { name: /show missing/i }));
    await settled(page);
    await t.hold(3_000);
    t.mark('tier-3', 'Pick tier III: the skills it still needs');
    await t.click(page.getByRole('button', { name: /^(tier )?(3|III)\b/i }).first());
    await settled(page);
    await t.hold(3_500);
    const picker = page.getByRole('combobox', { name: /adding to/i }).last();
    t.mark('picker', 'Adding to plan picker');
    await t.click(picker);
    await t.hold(2_000);
    await t.click(page.getByRole('option', { name: 'Gila: fly it' }));
    await page.waitForTimeout(SETTLE);
    await t.hold(2_500);
    t.mark('tier-3-in-plan', 'Tier III already In plan on Gila: fly it');
    await t.hold(3_500);
    t.mark('tier-4', 'Pick tier IV');
    await t.click(page.getByRole('button', { name: /^(tier )?(4|IV)\b/i }).first());
    await settled(page);
    await t.hold(3_500);
    t.mark('add-tier', 'Add tier IV to plan');
    await t.click(page.getByRole('button', { name: /add tier IV to plan/i }));
    await page.waitForTimeout(SETTLE);
    t.mark('tier-in-plan', 'Tier III In plan');
    await t.hold(5_000);
  });
  await shot('after-ch10');
  if (STOP <= 'ch10') return;

  await runTake(page, `${OUT}/ch11-close`, async (t) => {
    t.mark('close-drawer', 'Close the ship panel');
    await t.click(page.getByRole('button', { name: /close/i }).first());
    await page.waitForTimeout(SETTLE);
    t.mark('to-skills', 'Sidebar: Skills > Plans > Gila: fly it');
    await t.click(page.getByRole('link', { name: 'Skills', exact: true }).first());
    await page.waitForTimeout(SETTLE);
    await t.click(page.getByRole('link', { name: 'Plans', exact: true }).first());
    await page.getByText('Gila: fly it').first().waitFor();
    await settled(page);
    await t.click(page.getByText('Gila: fly it').first());
    await page.getByText(/Projected finish/i).first().waitFor();
    await settled(page);
    t.mark('plan', 'Plan with new entries and later Projected finish');
    await t.hold(4_500);
    t.mark('optimize-open', 'Optimize menu');
    await t.click(page.getByRole('button', { name: /^optimize$/i }).first());
    await t.hold(1_500);
    await t.click(page.getByRole('menuitem', { name: /optimize for me/i }));
    await page.getByRole('button', { name: /^accept/i }).waitFor();
    await settled(page);
    t.mark('compare', 'Compare modal with the saving');
    await t.hold(5_000);
    t.mark('accept', 'Accept');
    await t.click(page.getByRole('button', { name: /^accept/i }));
    await page.waitForTimeout(SETTLE);
    await t.hover(page.getByText(/Projected finish/i).first());
    t.mark('final', 'Plan header with the finish date');
    await t.hold(5_000);
  });
  await shot('after-ch11');
});
