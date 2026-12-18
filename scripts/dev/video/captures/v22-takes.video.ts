import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise, placePointer } from '../kit/recorder';
import { installDomCursor } from '../kit/domCursor';
import { Take } from '../kit/take';
import { readFileSync } from 'node:fs';
import { SEEDED_OP } from '../../sandbox/fleetSeed';
import { POST_OP, openV22 } from '../scenes/v22-fleets/world';

test.setTimeout(3_000_000);
const ROOT = process.env.VIDEO_OUT ?? 'test-results/v22';
const ONLY = process.env.V22_ONLY;
mkdirSync(ROOT, { recursive: true });

const record = async (page: Page, id: string, body: (t: Take) => Promise<void>) => {
  if (ONLY && ONLY !== id) return;
  await placePointer(page, 1100, 560);
  const t = new Take(page, id, `${ROOT}/${id}`);
  await t.begin();
  try {
    await body(t);
  } catch (e) {
    await page.screenshot({ path: `${ROOT}/fail-${id}.png`, scale: 'css' }).catch(() => undefined);
    throw e;
  }
  const r = await t.finish();
  console.log('TAKE', id, r ? `${r.seconds.toFixed(1)}s ${r.frames} frames` : 'none');
};

type Beat = (line: string, act?: () => Promise<unknown>) => Promise<void>;
const TM = JSON.parse(
  readFileSync(new URL('./v22-timing.json', import.meta.url), 'utf8')
) as Record<string, [number, number]>;
const TAIL = 0.45;
const LOOT = [
  'Mjolnir Heavy Missile\t24000',
  'Heavy Missile Launcher II\t9',
  'Damage Control II\t6',
  'Ballistic Control System II\t5',
  'Medium Shield Extender II\t4',
].join('\n');

const clock = (page: Page, first: string, last: string) => {
  const base = TM[first][0];
  const t0 = Date.now();
  const waitTo = async (sec: number) => {
    const ms = sec * 1000 - (Date.now() - t0);
    if (ms > 0) await page.waitForTimeout(ms);
  };
  const beat: Beat = async (line, act) => {
    await waitTo(TM[line][0] - base);
    if (act)
      await act().catch((e: Error) => console.log('BEATFAIL', line, e.message.slice(0, 120)));
  };
  const end = () => waitTo(TM[last][0] + TM[last][1] - base + TAIL);
  return { beat, end };
};

const chapter = async (
  page: Page,
  id: string,
  first: string,
  last: string,
  body: (t: Take, beat: Beat) => Promise<void>
) =>
  record(page, id, async (t) => {
    const c = clock(page, first, last);
    await body(t, c.beat);
    await c.end();
  });

const attempt = (t: Take) => ({
  click: (name: string, target: ReturnType<Page['locator']>, ms = 900) => t.click(target, name, ms),
  glide: (name: string, target: ReturnType<Page['locator']>, ms = 900) => t.glide(target, name, ms),
});

const go = async (page: Page, url: string) => {
  await page.waitForTimeout(1500);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
};

const renameViewer = async (page: Page, name: string) => {
  await page.addInitScript((to) => {
    const boss = new WeakSet<Node>();
    const fix = () => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeValue?.includes('Test Corp'))
          n.nodeValue = n.nodeValue.split('Test Corp').join('Halcyon Forge Industries');
        if (n.nodeValue?.includes('Test Alliance'))
          n.nodeValue = n.nodeValue.split('Test Alliance').join('Halcyon Alliance');
        if (n.nodeValue?.trim() === '1DQ1-A') n.nodeValue = 'Tama';
        if (n.nodeValue?.trim() === 'Aria Vance') {
          n.nodeValue = 'Arden Kessil';
          boss.add(n);
        }
        if (boss.has(n) || n.nodeValue?.trim() !== 'Arden Kessil') continue;
        const el = n.parentElement;
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if ((r.left < 220 && r.top > 880) || el.closest('dialog')) n.nodeValue = to;
      }
    };
    new MutationObserver(fix).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    setInterval(fix, 300);
  }, name);
};

test('V22 takes', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await installDomCursor(page);
  await renameViewer(page, 'Juno Castellan');
  await openV22(page, './fleets');
  await page.waitForTimeout(3000);

  await chapter(page, 'ch02-plan', '02-01', '02-11', async (t, beat) => {
    const a = attempt(t);
    await beat('02-01', async () => {
      await a.click('new-op', page.getByRole('button', { name: 'New fleet op' }), 800);
      await t.hold(800, 'dialog');
      await a.click('name', page.getByLabel('Name'), 500);
      await t.type('Sunday Tama roam', 'type-name');
    });
    await beat('02-02', () => a.glide('roles', page.getByText('Roles: DPS')));
    await beat('02-03', async () => {
      await a.click(
        'evetime',
        page.getByRole('button', { name: /Use EVE time/ }).or(page.getByText('Use EVE time')),
        900
      );
      await t.hold(900, 'eve-time-on');
      await a.click('time', page.locator('input[type="datetime-local"]'), 700);
      await page.locator('input[type="datetime-local"]').fill('2026-12-20T17:00');
      await t.hold(1500, 'time-set');
    });
    await beat('02-04', () => a.click('formup', page.getByLabel('Form up'), 700));
    await beat('02-05', async () => {
      const dialog = page.getByRole('dialog').last();
      for (const name of ['Caracal Missiles', 'Osprey Logi', 'Condor Tackle']) {
        await a.click('addfit', dialog.getByRole('button', { name: 'Add my fitting' }), 700);
        await a.click('fitpick', dialog.getByRole('combobox', { name: /Fitting/i }), 500);
        await a.click('fit-' + name, page.getByRole('option', { name }), 500);
      }
      for (const [ship, count] of [
        ['Caracal', '8'],
        ['Osprey', '2'],
        ['Condor', '2'],
      ]) {
        const box = dialog.getByLabel(new RegExp(`${ship} wanted`));
        await box.fill(count);
      }
      await t.hold(900, 'fits-added');
    });
    await beat('02-06', () =>
      a.click('link', page.getByRole('radio', { name: /Anyone with the link/ }))
    );
    await beat('02-07', async () => {
      await a.click('limit', page.getByLabel('Pilot limit'), 800);
      await page.keyboard.press('Control+A');
      await t.type('15', 'type-limit');
    });
    await beat('02-08', async () => {
      await a.click('newrule', page.getByRole('button', { name: 'New rule set' }), 800);
      await t.hold(900, 'rule-dialog');
    });
    await beat('02-09', async () => {
      const rule = page.getByRole('dialog').last();
      await a.click('rule-name', rule.getByLabel('Name'), 600);
      await t.type('New pilots', 'rule-name-type');
      await a.click('pct', rule.getByLabel(/Killmail percent/), 600);
      await page.keyboard.press('Control+A');
      await t.type('100', 'pct-type');
      await a.click('max', rule.getByLabel(/Most per claim/), 600);
      await t.type('30000000', 'max-type');
    });
    await beat('02-10', async () => {
      await a.glide(
        'window',
        page
          .getByRole('dialog')
          .last()
          .getByLabel(/Claim window/),
        700
      );
      await t.hold(900, 'window');
      await a.click('save-rule', page.getByRole('button', { name: 'Save rule set' }), 800);
      await t.hold(900, 'rule-saved');
    });
    await beat('02-11', async () => {
      await a.click('create', page.getByRole('button', { name: /Create op/i }), 800);
      await page.waitForTimeout(2500);
      await a.click(
        'menu',
        page.getByRole('button', { name: /More actions|Op menu/i }).first(),
        800
      );
      await t.hold(700, 'menu-open');
      await a.glide('ping', page.getByRole('menuitem', { name: /Copy Discord ping/i }));
    });
  });

  await go(page, `./fleets/${SEEDED_OP.memberView}`);
  await chapter(page, 'ch03-member', '03-01', '03-10', async (t, beat) => {
    const a = attempt(t);
    await beat('03-02', () => a.glide('doctrine', page.getByText('Doctrine ships').first()));
    await beat('03-03', async () => {
      await a.click(
        'signup',
        page.getByRole('button', { name: 'Sign up', exact: true }).first(),
        900
      );
      await t.hold(700, 'dialog');
      await a.click('caracal', page.getByRole('radio', { name: /Caracal/ }).first(), 800);
    });
    await beat('03-04', () => a.glide('share', page.getByText(/Share my skill check/)));
    await beat('03-05', () =>
      a.glide('canfly', page.getByRole('dialog').getByText('CAN FLY', { exact: false }).first())
    );
    await beat('03-06', async () => {
      const dialog = page.getByRole('dialog');
      await a.click('short', dialog.getByRole('radio', { name: /Cerberus/ }).first(), 800);
      await t.hold(900, 'short-shown');
      await a.click(
        'plan',
        dialog.getByRole('button', { name: /Create Skill Plan and add/i }),
        800
      );
      await t.hold(900, 'planned');
    });
    await beat('03-07', async () => {
      const dialog = page.getByRole('dialog');
      await a.click('back', dialog.getByRole('radio', { name: /Caracal/ }).first(), 700);
      await a.click('confirm', dialog.getByRole('button', { name: 'Sign up' }), 700);
      await page.waitForTimeout(1200);
    });
    await beat('03-08', async () => {
      await a.click('fit', page.getByText('View fit').first(), 400);
      await page.waitForTimeout(1000);
      await a.click('export', page.getByRole('button', { name: 'Export' }), 350);
      await a.click(
        'multibuy',
        page.getByRole('menuitem', { name: 'Copy multibuy list' }).first(),
        350
      );
    });
    await beat('03-09', async () => {
      await a.click('export2', page.getByRole('button', { name: 'Export' }), 350);
      await a.click('appraise', page.getByRole('menuitem', { name: 'Appraise in Market' }), 350);
      await page.waitForTimeout(1400);
      await a.click('more', page.getByRole('button', { name: 'More actions for Caracal' }), 350);
      await a.click('market', page.getByRole('menuitem', { name: 'View in Market' }), 350);
      await page.waitForTimeout(3200);
    });
    await beat('03-10', async () => {
      await t.hold(5000, 'market');
    });
  });

  await go(page, `./fleets/${SEEDED_OP.live}`);
  await chapter(page, 'ch04-signups', '04-01', '04-02', async (t, beat) => {
    const a = attempt(t);
    await beat('04-01', () => a.click('tab', page.getByRole('tab', { name: /Sign-ups/ }), 900));
    await beat('04-02', () => a.glide('short', page.getByText(/skill short/).first()));
  });

  await go(page, `./fleets/${SEEDED_OP.live}`);
  await page.getByRole('tab', { name: /Sign-ups/ }).click();
  await page.waitForTimeout(1500);
  await chapter(page, 'ch04-checks', '04-03', '04-05', async (t, beat) => {
    const a = attempt(t);
    const row = page.getByRole('row', { name: /Edda Voss/ }).first();
    await beat('04-03', async () => {
      await a.glide('row', row, 800);
      await row.click({ button: 'right' });
      await t.hold(900, 'menu');
      await a.click('checks', page.getByRole('menuitem', { name: 'Public checks' }), 700);
    });
  });

  await go(page, `./fleets/${SEEDED_OP.live}`);
  await chapter(page, 'ch05-live', '05-01', '05-06', async (t, beat) => {
    const a = attempt(t);
    await beat('05-02', () => a.glide('server', page.getByText('Use server tracking')));
    await beat('05-03', () => a.click('tab', page.getByRole('tab', { name: /Sign-ups/ }), 900));
    await beat('05-04', () =>
      a.glide('copy', page.getByRole('button', { name: 'Copy name' }).first())
    );
    await beat('05-06', () => a.click('att', page.getByRole('tab', { name: /Attendance/ }), 900));
  });

  await go(page, `./fleets/${POST_OP}`);
  await chapter(page, 'ch06-op', '06-01', '06-10', async (t, beat) => {
    const a = attempt(t);
    await beat('06-01', () => a.click('summary', page.getByRole('tab', { name: /Summary/ }), 900));
    await beat('06-04', async () => {
      await a.click(
        'approve',
        page.getByRole('button', { name: /Approve the claim of Juno Castellan/ }),
        900
      );
      await t.hold(1200, 'approved');
    });
    await beat('06-05', () =>
      a.glide('flag', page.getByRole('button', { name: /different hull/ }))
    );
    await beat('06-06', async () => {
      await a.click(
        'copy-menu',
        page.getByRole('button', { name: /More actions for Juno Castellan/ }).first(),
        800
      );
      await a.click('copy', page.getByRole('menuitem', { name: 'Copy amount' }), 700);
      await a.click(
        'paid',
        page.getByRole('button', { name: /Mark the claim of Juno Castellan paid/ }),
        900
      );
      await t.hold(1000, 'paid');
    });
    await beat('06-07', async () => {
      await a.click('split', page.getByRole('button', { name: /Split payout/ }).first(), 900);
      await t.hold(700, 'split-open');
      const dialog = page.getByRole('dialog').last();
      await a.click('items', dialog.getByRole('button', { name: 'Item list' }), 700);
      await a.click('pile', dialog.locator('#split-items'), 600);
      await dialog.locator('#split-items').fill(LOOT);
      await t.hold(1500, 'priced');
    });
    await beat('06-08', async () => {
      await a.click(
        'change',
        page.getByRole('dialog').getByRole('button', { name: /Change split or pilots/ }),
        800
      );
      await t.hold(1500, 'minutes-held');
    });
    await beat('06-09', async () => {
      await a.click(
        'create',
        page.getByRole('dialog').getByRole('button', { name: /Create payout/ }),
        900
      );
      await t.hold(1500, 'created');
    });
  });

  await go(page, './fleets/stats');
  await chapter(page, 'ch07-stats', '07-01', '07-02', async (t, beat) => {
    const a = attempt(t);
    await beat('07-02', async () => {
      await a.click(
        'pilot',
        page.getByRole('row').getByRole('link', { name: 'Juno Castellan' }).first(),
        900
      );
      await t.hold(900, 'modal');
      await a.click('interactions', page.getByRole('tab', { name: /Interactions/ }), 900);
      await t.hold(1500, 'list');
    });
  });
});
