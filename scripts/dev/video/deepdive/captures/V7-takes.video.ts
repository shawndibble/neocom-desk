/** V7 takes: one continuous recording per chapter, chained through one world. Needs emulators + Vite on 5174 (VITE_FIREBASE_EMULATORS=1). */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { at } from '../mocks/V7-data';
import { installOrigin, startRig } from '../mocks/V7-rig';
import { scanText } from '../mocks/V7-scans';
import { sendToOrebound, syncOrebound } from '../mocks/V7-seed';
import { Take } from '../mocks/V7-take';
import { HOLD_TEXT } from '../mocks/V7-world';

const ORIGIN = process.env.V7_ORIGIN ?? 'http://localhost:5174';
const FORCED = 'k7m2xp';
test.use({ baseURL: `${ORIGIN}/` });
test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? '/mnt/project-files/deep-dive-video/captures/V7';
const SCRATCH = process.env.V7_SCRATCH ?? '/tmp/v7-scratch';
const ORDER = ['ch01-alert', 'ch02-course', 'ch03-first-scan', 'ch05-mining', 'ch04-fleet', 'ch06-cleared', 'ch07-sell', 'ch08-yesterday', 'ch09-pay', 'ch10-wallet'];
const FROM = ORDER.indexOf(process.env.V7_FROM ?? ORDER[0]!);
const RECORD = new Set((process.env.V7_TAKES ?? ORDER.join(',')).split(',').filter(Boolean));
const START: Record<string, [number, string]> = {
  'ch01-alert': [at(18, 40), './settings/notifications'],
  'ch02-course': [at(18, 45), './calendar'],
  'ch03-first-scan': [at(19, 6), './calendar'],
  'ch05-mining': [at(19, 26), './mining/survey'],
  'ch04-fleet': [at(19, 26), './mining/survey'],
  'ch06-cleared': [at(21, 40), './mining/survey'],
  'ch07-sell': [at(22, 30), './mining/overview'],
  'ch08-yesterday': [at(23, 50), './mining/tax'],
  'ch09-pay': [at(7, 8, 29), './mining/tax'],
  'ch10-wallet': [at(7, 8, 29), './wallet/journal'],
};

const num = (v: string | undefined) => Number((v ?? '0').replace(/,/g, ''));

test('V7 takes', async ({ page }) => {
  mkdirSync(SCRATCH, { recursive: true });
  const first = ORDER[FROM]!;
  const rig = await startRig(page, `${SCRATCH}`, START[first]![0], START[first]![1]);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write', 'notifications']);
  const wait = (ms: number) => page.waitForTimeout(ms);
  const link = (href: string) => page.locator(`a[href="${href}"]`).first();
  const bodyText = async () => (await page.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' | ');
  const facts = async () => {
    const t = await bodyText();
    return { amount: num(/AMOUNT \| ([\d,]+) ISK/i.exec(t)?.[1]), reason: /REASON \| (.*?)(?: \| \?)? \| COPY/i.exec(t)?.[1] ?? '' };
  };
  const durations: Record<string, number> = {};

  const stage = async (id: string, withGoto = true) => {
    const [clock, path] = START[id]!;
    await rig.setClock(clock);
    if (withGoto) await page.goto(path);
    await wait(6000);
  };

  const take = async (id: string, body: (t: Take) => Promise<void>) => {
    const record = RECORD.has(id);
    const t = new Take(page, id, record ? `${ROOT}/${id}` : null);
    await t.begin();
    const began = Date.now();
    await body(t).catch(async (e) => {
      await page.screenshot({ path: `${SCRATCH}/fail-${id}.png` }).catch(() => undefined);
      throw e;
    });
    const r = await t.finish();
    durations[id] = r ? r.seconds : (Date.now() - began) / 1000;
    console.log('TAKE', id, record ? 'recorded' : 'fast', durations[id]!.toFixed(1), 's', r ? `${r.frames} frames` : '');
  };

  const gotoSafe = async (path: string) => {
    await page.goto(path).catch(async () => {
      await wait(2500);
      await page.goto(path);
    });
  };
  const dbg = (name: string) => page.screenshot({ path: `${SCRATCH}/dbg-${name}.png` }).catch(() => undefined);
  const run = (id: string) => ORDER.indexOf(id) >= FROM;

  if (run('ch01-alert')) {
    await stage('ch01-alert');
    await take('ch01-alert', async (t) => {
      await t.click(page.getByPlaceholder(/search events/i), 'click-search');
      t.mark('search-pop');
      await t.type('shared moon pop', 'type-search');
      await t.hold(3500, 'hold-search');
      await t.click(page.getByText('Shared moon pop', { exact: true }).first(), 'click-pop-row');
      t.mark('pop-row-open');
      await t.hold(4000);
      await t.click(page.getByText(/Warn-ahead times/).first(), 'click-warn-ahead');
      t.mark('warn-ahead-open');
      await t.hold(3500);
      const select = page.locator('select, [role=combobox]').filter({ hasText: /minutes before|At the pop time/ }).first();
      await t.click(select, 'click-lead-select');
      await t.hold(1500, 'hold-options');
      await t.click(page.getByRole('option', { name: '15 minutes before' }), 'click-15');
      t.mark('lead-15-minutes');
      await t.hold(4500);
    });
  }

  if (run('ch02-course')) {
    await stage('ch02-course');
    await take('ch02-course', async (t) => {
      await t.glide(page.getByText('Orebound Refinery').first(), 'glide-pop');
      await t.hold(400, 'hover-pop');
      t.mark('click-pop');
      await t.click(page.getByText('Orebound Refinery').first(), 'click-pop');
      await t.hold(5000, 'hold-detail');
      t.mark('pop-detail');
      await t.click(page.getByRole('button', { name: /set destination/i }).first(), 'click-set-destination');
      t.mark('destination-set');
      await t.hold(5000);
    });
    console.log('CALLS2', JSON.stringify(rig.s.calls.map((c) => c.kind)));
  }

  if (run('ch03-first-scan')) {
    await stage('ch03-first-scan');
    await page.evaluate((id) => { (window as unknown as { __forceShare: string }).__forceShare = id; }, FORCED);
    rig.s.scanStamp = at(19, 6);
    await take('ch03-first-scan', async (t) => {
      await t.glidePoint(720, 400, 'glide-rest');
      t.mark('on-calendar');
      await t.hold(3500);
      t.mark('paste-scan-1');
      await t.paste(scanText(1), 'paste-scan-1');
      await page.waitForURL(/mining\/survey/, { timeout: 30_000 });
      await wait(3000);
      await t.hold(4500, 'hold-prompt');
      t.mark('link-prompt');
      await t.click(page.getByRole('button', { name: 'Link', exact: true }), 'click-link');
      t.mark('linked');
      await wait(2500);
      await t.hold(4000, 'hold-linked');
      await t.click(link('/calendar'), 'click-calendar');
      await wait(6000);
      await t.click(page.getByText('Orebound Refinery').first(), 'click-pop');
      t.mark('pop-shows-survey');
      await t.hold(5000);
      await t.key('Escape', 'close-pop');
      await t.click(page.getByRole('button', { name: /go to/i }).first(), 'click-go-to');
      await wait(1500);
      await t.hold(1500, 'hold-palette');
      await t.type('survey', 'type-go-to');
      await wait(1500);
      await dbg('goto-results');
      await t.hold(1500, 'hold-results');
      await t.click(page.getByText(/Mining\s*›\s*Survey/).first(), 'click-mining-survey');
      await page.waitForURL(/mining\/survey/, { timeout: 15_000 });
      await wait(5000);
      await dbg('after-survey-return');
      const info = page.getByRole('button', { name: /additional information/i }).first();
      const opened = await page.getByText('Location', { exact: true }).first().isVisible().catch(() => false);
      await t.click(info, 'click-additional-info');
      if (opened) {
        await t.hold(1500, 'hold-collapsed');
        await t.click(info, 'click-additional-info-open');
      }
      t.mark('additional-info');
      await wait(800);
      await dbg('info-open');
      await t.hold(5000);
    });
    console.log('SURVEY', rig.s.popSurveyId);
  }

  if (run('ch05-mining')) {
    await stage('ch05-mining');
    rig.s.scanStamp = at(19, 26);
    await take('ch05-mining', async (t) => {
      await t.glidePoint(900, 300, 'glide-survey');
      t.mark('survey-scan-1');
      await t.hold(3500);
      t.mark('paste-scan-2');
      await t.paste(scanText(2), 'paste-scan-2');
      await wait(6000);
      t.mark('second-scan');
      await t.hold(4500);
      await t.scrollBy(520, 'scroll-to-ore-bars');
      await wait(800);
      t.mark('value-bars');
      await t.hold(5000);
      await t.scrollBy(-520, 'scroll-back');
      await wait(800);
      await t.glidePoint(560, 658, 'glide-pace');
      t.mark('pace-eta');
      await t.hold(4500);
      await t.click(page.getByRole('button', { name: /assign taxes/i }).first(), 'click-assign-taxes');
      t.mark('assign-taxes');
      await t.hold(5000);
    });
  }

  if (run('ch04-fleet')) {
    await stage('ch04-fleet');
    await take('ch04-fleet', async (t) => {
      await t.click(page.getByRole('button', { name: /more copy options/i }).first(), 'click-caret');
      t.mark('copy-menu');
      await t.hold(3000);
      await t.click(page.getByRole('menuitem', { name: /configure chat message/i }), 'click-configure');
      t.mark('configure-chat');
      await t.hold(5000);
      await t.key('Escape', 'close-configure');
      await t.hold(1500);
      await t.click(page.getByRole('button', { name: 'Copy chat message' }).first(), 'click-copy');
      t.mark('copied');
      await t.hold(4500);
    });
    const message = await page.evaluate(() => navigator.clipboard.readText());
    console.log('CHAT', JSON.stringify(message));
    if (RECORD.has('ch04-fleet')) writeFileSync(`${ROOT}/ch04-fleet/chat-message.txt`, message);
    const guest = await page.context().browser()!.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1.5, colorScheme: 'dark', baseURL: `${ORIGIN}/` });
    const pub = await guest.newPage();
    if (ORIGIN !== 'http://localhost:5174') await installOrigin(guest, ORIGIN);
    await pub.clock.install({ time: at(19, 26) });
    await pub.goto(`./s/${rig.s.popSurveyId}`);
    await pub.waitForTimeout(9000);
    const pt = new Take(pub, 'ch04-fleet-public', RECORD.has('ch04-fleet') ? `${ROOT}/ch04-fleet-public` : null);
    await pt.begin();
    await pt.glidePoint(560, 90, 'glide-intro');
    pt.mark('public-page');
    await pt.hold(4500);
    await pt.glidePoint(320, 480, 'glide-bars');
    pt.mark('public-progress');
    await pt.hold(4500);
    await pt.finish();
    await guest.close();
  }

  if (run('ch06-cleared')) {
    await stage('ch06-cleared');
    await take('ch06-cleared', async (t) => {
      await t.click(page.getByRole('button', { name: /mark field cleared/i }).first(), 'click-mark-cleared');
      t.mark('field-cleared');
      await t.hold(4500);
      await t.click(link('/calendar'), 'click-calendar');
      await wait(6000);
      await t.click(page.getByText('Orebound Refinery').first(), 'click-pop');
      t.mark('pop-cleared');
      await t.hold(5000);
    });
  }

  if (run('ch07-sell')) {
    await stage('ch07-sell');
    await take('ch07-sell', async (t) => {
      await t.glidePoint(1150, 556, 'glide-chart');
      t.mark('raw-vs-refined');
      await t.hold(4500);
      await t.glidePoint(330, 200, 'glide-totals');
      t.mark('overview-totals');
      await t.hold(3500);
      t.mark('copy-hold');
      t.mark('paste-hold');
      await t.paste(HOLD_TEXT, 'paste-hold');
      await page.waitForURL(/appraisal/, { timeout: 30_000 });
      await wait(4000);
      t.mark('appraisal');
      await t.hold(5000);
      const popup = page.context().waitForEvent('page', { timeout: 15_000 });
      await t.key('Alt+J', 'alt-j');
      const janice = await popup;
      await janice.waitForURL(/janice/, { timeout: 10_000 }).catch(() => undefined);
      t.mark('janice-opened');
      await wait(2500);
      if (RECORD.has('ch07-sell')) await janice.screenshot({ path: `${ROOT}/ch07-sell/janice-tab.png` });
      await janice.close();
      await t.hold(2000, 'back-on-appraisal');
      await t.click(link('/contracts'), 'click-contracts');
      await wait(4000);
      t.mark('contracts-list');
      await t.hold(3500);
      await t.click(page.getByText('https://janice.e-351.com/a/Ke7Wp2', { exact: true }).first(), 'click-contract');
      await wait(2500);
      t.mark('contract-detail');
      await t.hold(5000);
      const opened = page.context().waitForEvent('page', { timeout: 15_000 });
      await t.click(page.getByRole('button', { name: /open janice\.e-351\.com/i }).or(page.getByRole('link', { name: /open janice\.e-351\.com/i })).first(), 'click-open-janice');
      const jp = await opened;
      await jp.waitForURL(/janice/, { timeout: 10_000 }).catch(() => undefined);
      t.mark('janice-from-contract');
      await wait(2500);
      if (RECORD.has('ch07-sell')) await jp.screenshot({ path: `${ROOT}/ch07-sell/janice-opened.png` });
      await jp.close();
      await t.hold(3500, 'back-on-contract');
    });
  }

  if (run('ch08-yesterday')) {
    await stage('ch08-yesterday');
    await take('ch08-yesterday', async (t) => {
      await t.glidePoint(720, 300, 'glide-rest');
      t.mark('unassigned-card');
      await t.hold(4500);
      await t.click(page.getByRole('button', { name: /assign next/i }).first(), 'click-assign-next');
      await t.hold(2000, 'hold-dialog');
      await t.click(page.getByRole('combobox', { name: 'Payee' }), 'click-payee');
      await t.click(page.getByRole('option', { name: /Copperline Mining/ }), 'click-copperline');
      t.mark('copperline-8');
      await t.hold(4000);
      await t.click(page.getByRole('button', { name: /^Assign to Copperline Mining/i }), 'click-assign-to');
      t.mark('you-owe-two');
      await t.hold(5000);
    });
  }

  if (run('ch09-pay')) {
    await syncOrebound(at(6, 40, 29));
    await stage('ch09-pay');
    await page.reload();
    await wait(5000);
    await rig.setClock(at(7, 0, 29));
    await take('ch09-pay', async (t) => {
      const dialog = page.getByRole('dialog');
      const copyAll = async (prefix: string) => {
        const buttons = dialog.getByRole('button', { name: /^copy/i });
        const count = await buttons.count();
        for (let i = 0; i < count; i += 1) {
          await t.click(buttons.nth(i), `${prefix}-copy-${i + 1}`);
          await t.hold(1800, `${prefix}-copied-${i + 1}`);
        }
      };
      await t.glidePoint(720, 300, 'glide-rest');
      t.mark('tax-page');
      await t.hold(3500);
      await t.click(page.getByRole('button', { name: 'Settle up', exact: true }).first(), 'click-settle-orebound');
      await wait(1500);
      t.mark('settle-orebound');
      await t.hold(4500);
      const one = await facts();
      await copyAll('orebound');
      t.mark('orebound-copied');
      await t.click(dialog.getByRole('button', { name: /Open in EVE/ }), 'click-open-in-eve');
      t.mark('open-in-eve');
      await t.hold(4000);
      rig.s.oreboundAmount = one.amount;
      rig.s.oreboundReason = one.reason;
      rig.s.paid.orebound = true;
      await sendToOrebound(one.amount, one.reason);
      await rig.setClock(at(7, 6, 29));
      await t.click(dialog.getByRole('button', { name: 'Record payment' }), 'click-record-orebound');
      t.mark('orebound-recorded');
      await t.hold(4000);
      await t.click(page.getByRole('button', { name: 'Settle up', exact: true }).first(), 'click-settle-copperline');
      await wait(1500);
      t.mark('settle-copperline');
      await t.hold(4500);
      const two = await facts();
      await copyAll('copperline');
      await t.click(dialog.getByRole('button', { name: /Open in EVE/ }), 'click-open-in-eve-2');
      await t.hold(3500);
      rig.s.copperlineAmount = two.amount;
      rig.s.copperlineReason = two.reason;
      rig.s.paid.copperline = true;
      await rig.setClock(at(7, 8, 29));
      await t.click(dialog.getByRole('button', { name: 'Record payment' }), 'click-record-copperline');
      t.mark('copperline-recorded');
      await t.hold(5000);
      t.mark('owe-nothing');
      await t.hold(3500);
    });
    console.log('CALLS9', JSON.stringify(rig.s.calls.map((c) => c.kind)));
  }

  if (run('ch10-wallet')) {
    await gotoSafe('./wallet/journal');
    await wait(3000);
    await page.getByRole('button', { name: /refresh/i }).first().click().catch(() => undefined);
    await wait(5000);
    await gotoSafe('./mining/tax');
    await wait(8000);
    await stage('ch10-wallet');
    await take('ch10-wallet', async (t) => {
      await t.glidePoint(720, 300, 'glide-rest');
      t.mark('journal');
      await t.hold(4500);
      const code = rig.s.oreboundReason.split(' ')[0] ?? '';
      const orebound = page.getByText(new RegExp(code)).first();
      const orbLinked = (await orebound.count()) > 0 && (await orebound.evaluate((el) => !!el.closest('a,button')));
      console.log('OREBOUND link', orbLinked);
      await t.click(page.getByText(/Moon tax 11-27/).first(), 'click-copperline-reason');
      await wait(3000);
      t.mark('copperline-row');
      await t.hold(orbLinked ? 4500 : 5000);
      if (orbLinked) {
        await t.key('Escape', 'close-row');
        await t.hold(1500);
        await t.click(link('/wallet'), 'click-wallet');
        await wait(2000);
        await t.click(link('/wallet/journal'), 'click-journal');
        await wait(3000);
        await t.click(orebound, 'click-orebound-reason');
        await wait(3000);
        t.mark('orebound-row');
        await t.hold(5000);
      }
    });
    console.log('URL10', page.url());
  }

  writeFileSync(`${SCRATCH}/durations.json`, JSON.stringify(durations, null, 2));
  expect(true).toBe(true);
});
