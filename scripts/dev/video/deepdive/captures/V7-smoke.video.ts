/** V7 smoke: every page of the moon-mining evening in its key state (1440x960 PNGs). Needs emulators + Vite on 5174 (VITE_FIREBASE_EMULATORS=1). */
import { test } from '@playwright/test';
import { at } from '../mocks/V7-data';
import { startRig } from '../mocks/V7-rig';
import { scanText } from '../mocks/V7-scans';
import { HOLD_TEXT } from '../mocks/V7-world';
import { sendToOrebound, syncOrebound } from '../mocks/V7-seed';

test.use({ baseURL: 'http://localhost:5174/' });
test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/V7-smoke';

test('V7 smoke', async ({ page }) => {
  const from = Number(process.env.V7_FROM ?? 1);
  const rig = await startRig(page, OUT, from >= 8 ? at(23, 50) : from === 7 ? at(22, 30) : at(18, 40), from >= 8 ? './mining/tax' : from === 7 ? './calendar' : './settings/notifications');
  if (from <= 6) {
    await page.waitForTimeout(5000);
    await page.getByPlaceholder(/search events/i).fill('shared moon pop');
    await page.waitForTimeout(1000);
    await page.getByText('Shared moon pop', { exact: true }).first().click().catch((e) => console.log('row', String(e).slice(0, 150)));
    await page.waitForTimeout(1000);
    await page.getByText(/Warn-ahead times/).first().click().catch((e) => console.log('warn', String(e).slice(0, 120)));
    await page.waitForTimeout(800);
    await rig.shot('01-notifications');
    const select = page.locator('select, [role=combobox]').filter({ hasText: /minutes before|At the pop time/ }).first();
    console.log('SELECT count', await select.count());
    await select.selectOption({ label: '15 minutes before' }).catch(async (e) => {
      console.log('selectOption', String(e).slice(0, 120));
      await select.click();
      await page.getByRole('option', { name: '15 minutes before' }).click();
    });
    await rig.shot('01-notifications-15m');

    await page.goto('./calendar');
    await rig.setClock(at(18, 45));
    await page.waitForTimeout(6000);
    await page.getByText('Orebound Refinery').first().click();
    await rig.shot('02-calendar-pop-detail');
    await page.getByRole('button', { name: /set destination/i }).first().click().catch((e) => console.log('dest', String(e).slice(0, 150)));
    await rig.shot('02-calendar-destination');
    console.log('CALLS', JSON.stringify(rig.s.calls));

    await rig.setClock(at(19, 4));
    await page.goto('./calendar');
    await page.waitForTimeout(5000);
    await rig.setClock(at(19, 5));
    rig.s.scanStamp = at(19, 5);
    await rig.paste(scanText(1));
    await page.waitForURL(/mining\/survey/, { timeout: 30_000 }).catch((e) => console.log('no survey url', String(e).slice(0, 100)));
    await rig.shot('03-first-scan-prompt');
    console.log('URL', page.url());
    await page.getByRole('button', { name: 'Link', exact: true }).click().catch((e) => console.log('link', String(e).slice(0, 150)));
    await page.waitForTimeout(3000);
    await page.goto('./mining/survey');
    await page.waitForTimeout(3000);
    await page.waitForTimeout(1500);
    await page.getByRole('button', { name: /additional information/i }).first().click().catch((e) => console.log('info', String(e).slice(0, 150)));
    await rig.shot('03-first-scan-linked');
    const surveyId = rig.s.popSurveyId ?? '';
    console.log('SURVEY', surveyId);

    await page.goto('./calendar');
    await page.waitForTimeout(4000);
    await page.getByText('Orebound Refinery').first().click();
    await rig.shot('03-calendar-pop-with-survey');
    await page.keyboard.press('Escape');

    await rig.setClock(at(19, 8));
    await page.goto('./mining/survey');
    await page.waitForTimeout(4000);
    const caret = page.getByRole('button', { name: /more copy options/i }).first();
    const copyBtn = page.getByRole('button', { name: 'Copy chat message' }).first();
    console.log('CHAT buttons', await caret.count());
    await caret.click().catch((e) => console.log('caret', String(e).slice(0, 150)));
    await rig.shot('04-chat-menu');
    await page.getByRole('menuitem', { name: /configure chat message/i }).click().catch((e) => console.log('cfg', String(e).slice(0, 150)));
    await rig.shot('04-chat-config');
    await page.keyboard.press('Escape');
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await copyBtn.click().catch((e) => console.log('copy', String(e).slice(0, 150)));
    await rig.shot('04-chat-copied');
    console.log('CLIP', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText()).catch((e) => String(e))));

    const guest = await page.context().browser()!.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1.5, colorScheme: 'dark', baseURL: 'http://localhost:5174/' });
    const pub = await guest.newPage();
    await pub.clock.install({ time: at(19, 9) });
    await pub.goto(`./s/${surveyId}`);
    await pub.waitForTimeout(8000);
    await pub.screenshot({ path: `${OUT}/04-public-page.png` });
    await guest.close();

    await rig.setClock(at(19, 25));
    await page.goto('./mining/survey');
    await page.waitForTimeout(4000);
    rig.s.scanStamp = at(19, 25);
    await rig.paste(scanText(2));
    await page.waitForTimeout(6000);
    await rig.shot('05-second-scan');
    await copyBtn.click().catch((e) => console.log('copy2', String(e).slice(0, 120)));
    console.log('CLIP2', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText()).catch((e) => String(e))));
    await page.getByRole('button', { name: /assign taxes/i }).first().click().catch((e) => console.log('assign', String(e).slice(0, 150)));
    await rig.shot('05-assign-dialog');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /assign taxes/i }).first().click().catch(() => undefined);
    await rig.shot('05-assign-note');

    await rig.setClock(at(21, 40));
    await page.goto('./mining/survey');
    await page.waitForTimeout(4000);
    await page.getByRole('button', { name: /mark field cleared/i }).first().click().catch((e) => console.log('clear', String(e).slice(0, 150)));
    await rig.shot('06-cleared-survey');
    await page.goto('./calendar');
    await page.waitForTimeout(4000);
    await page.getByText('Orebound Refinery').first().click();
    await rig.shot('06-calendar-pop-cleared');
    await page.keyboard.press('Escape');

  }
  if (from <= 7) {
    await rig.setClock(at(22, 30));
    await page.goto('./calendar');
    await page.waitForTimeout(3000);
    await rig.paste(HOLD_TEXT);
    await page.waitForURL(/appraisal/, { timeout: 30_000 }).catch((e) => console.log('no appraisal', String(e).slice(0, 100)));
    await rig.shot('07-appraisal');
    const popup = page.context().waitForEvent('page', { timeout: 15_000 }).catch(() => null);
    await page.keyboard.press('Alt+J');
    const janice = await popup;
    if (janice) {
      await janice.waitForURL(/janice/, { timeout: 10_000 }).catch(() => undefined);
      console.log('JANICE tab', janice.url());
      await janice.waitForTimeout(2000);
      await janice.screenshot({ path: `${OUT}/07-janice-tab.png` });
      await janice.close();
    }
    await page.goto('./contracts');
    await page.waitForTimeout(4000);
    await rig.shot('07-contracts-list');
    await page.getByText('https://janice.e-351.com/a/Ke7Wp2', { exact: true }).first().click().catch((e) => console.log('contract', String(e).slice(0, 150)));
    await rig.shot('07-contract-detail');
    const opened = page.context().waitForEvent('page', { timeout: 15_000 }).catch(() => null);
    await page.getByRole('button', { name: /open janice\.e-351\.com/i }).or(page.getByRole('link', { name: /open janice\.e-351\.com/i })).first().click().catch((e) => console.log('openJanice', String(e).slice(0, 120)));
    const jp = await opened;
    if (jp) {
      await jp.waitForURL(/janice/, { timeout: 10_000 }).catch(() => undefined);
      console.log('JANICE open', jp.url());
      await jp.screenshot({ path: `${OUT}/07-janice-opened.png` });
      await jp.close();
    }

  }
  await rig.setClock(at(23, 50));
  await page.goto('./mining/tax');
  await page.waitForTimeout(4000);
  await rig.shot('08-mining-tax');
  await page.getByRole('button', { name: /assign next/i }).first().click();
  await page.getByRole('combobox', { name: 'Payee' }).click();
  await page.getByRole('option', { name: /Copperline Mining/ }).click();
  await page.waitForTimeout(1000);
  await rig.shot('08-assign-copperline');
  await page.getByRole('button', { name: /^Assign to Copperline Mining/i }).click();
  await rig.shot('08-after-assign');
  const bodyText = async () => (await page.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' | ');
  const settleFacts = async () => {
    const t = await bodyText();
    const amount = Number((/AMOUNT \| ([\d,]+) ISK/i.exec(t)?.[1] ?? '0').replace(/,/g, ''));
    const reason = /REASON \| (.*?)(?: \| \?)? \| COPY/i.exec(t)?.[1] ?? '';
    return { amount, reason };
  };

  await syncOrebound(at(6, 40, 29));
  await rig.setClock(at(7, 0, 29));
  await page.reload();
  await page.waitForTimeout(4000);
  await page.getByRole('button', { name: 'Settle up', exact: true }).first().click();
  await page.waitForTimeout(1500);
  await rig.shot('09-settle-orebound');
  const one = await settleFacts();
  console.log('SETTLE1', JSON.stringify(one), (await bodyText()).slice(0, 600));
  await page.getByRole('button', { name: /Open in EVE/ }).first().click().catch((e) => console.log('openEve1', String(e).slice(0, 120)));
  await page.waitForTimeout(1500);
  await rig.shot('09-settle-orebound-opened');
  rig.s.oreboundAmount = one.amount;
  rig.s.oreboundReason = one.reason;
  rig.s.paid.orebound = true;
  await sendToOrebound(one.amount, one.reason);
  await rig.setClock(at(7, 6, 29));
  await page.getByRole('button', { name: 'Record payment' }).click().catch((e) => console.log('record1', String(e).slice(0, 120)));
  await rig.shot('09-orebound-recorded');

  await page.getByRole('button', { name: 'Settle up', exact: true }).first().click().catch((e) => console.log('settle2', String(e).slice(0, 120)));
  await page.waitForTimeout(1500);
  await rig.shot('09-settle-copperline');
  const two = await settleFacts();
  console.log('SETTLE2', JSON.stringify(two));
  await page.getByRole('button', { name: /Open in EVE/ }).first().click().catch((e) => console.log('openEve2', String(e).slice(0, 120)));
  await page.waitForTimeout(1000);
  rig.s.copperlineAmount = two.amount;
  rig.s.copperlineReason = two.reason;
  rig.s.paid.copperline = true;
  await rig.setClock(at(7, 8, 29));
  await page.getByRole('button', { name: 'Record payment' }).click().catch((e) => console.log('record2', String(e).slice(0, 120)));
  await rig.shot('09-copperline-recorded');
  console.log('CALLS', JSON.stringify(rig.s.calls.map((c) => c.kind)));
  console.log('BODY9', (await bodyText()).slice(0, 700));

  await page.goto('./mining/tax');
  await page.waitForTimeout(8000);
  await rig.shot('10-tax-after-journal');
  await page.goto('./wallet/journal');
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /refresh/i }).first().click().catch((e) => console.log('refresh', String(e).slice(0, 120)));
  await page.waitForTimeout(5000);
  await rig.shot('10-wallet-journal-fresh');
  await page.goto('./mining/tax');
  await page.waitForTimeout(8000);
  await page.goto('./wallet/journal');
  await page.waitForTimeout(5000);
  await rig.shot('10-wallet-journal');
  await page.getByText(/MT2AIWXZ|Moon tax 11-27/).first().click().catch((e) => console.log('reasonLink', String(e).slice(0, 150)));
  await rig.shot('10-reason-link-landing');
  console.log('URL10', page.url());

  await page.goto('./mining/overview');
  await page.waitForTimeout(5000);
  await rig.shot('11-overview');
  await page.mouse.wheel(0, 900);
  await rig.shot('11-overview-lower');
});
