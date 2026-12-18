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
    const fix = () => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeValue?.trim() === '1DQ1-A') n.nodeValue = 'Tama';
        if (n.nodeValue?.trim() === 'Aria Vance') n.nodeValue = 'Arden Kessil';
        if (n.nodeValue?.trim() !== 'Arden Kessil') continue;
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
    await beat('02-03', () => a.glide('time', page.getByText('Use EVE time')));
    await beat('02-04', () => a.click('formup', page.getByLabel('Form up'), 700));
    await beat('02-05', () =>
      a.glide(
        'fits',
        page
          .getByRole('dialog')
          .getByText(/fitting/i)
          .first()
      )
    );
    await beat('02-06', () =>
      a.click('link', page.getByRole('radio', { name: /Anyone with the link/ }))
    );
    await beat('02-07', () => a.glide('limit', page.getByLabel('Pilot limit')));
    await beat('02-08', () => a.glide('reimb', page.getByLabel(/Reimbursement/i).first()));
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
    await beat('03-05', async () => {
      await a.click(
        'confirm',
        page.getByRole('dialog').getByRole('button', { name: 'Sign up' }),
        800
      );
      await page.waitForTimeout(1500);
    });
    await beat('03-06', () =>
      a.glide('canfly', page.getByText('CAN FLY', { exact: false }).first())
    );
    await beat('03-08', () => a.glide('fit', page.getByText('View fit').first()));
    await beat('03-10', () =>
      a.glide('calendar', page.getByText('CALENDAR', { exact: false }).first())
    );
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
    const row = page.getByRole('row').nth(5);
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
    await beat('06-03', () =>
      a.click('overview', page.getByRole('tab', { name: /Overview/ }), 900)
    );
    await beat('06-04', () =>
      a.glide('approve', page.getByRole('button', { name: 'Approve' }).first())
    );
    await beat('06-05', () => a.glide('flag', page.getByText('Flew a different hull')));
    await beat('06-06', () =>
      a.glide('amount', page.getByRole('button', { name: 'Approve' }).nth(1))
    );
    await beat('06-07', () => a.click('summary2', page.getByRole('tab', { name: /Summary/ }), 900));
    await beat('06-08', () =>
      a.glide('split', page.getByRole('button', { name: /Split payout/ }).first())
    );
  });

  await go(page, './fleets/stats');
  await chapter(page, 'ch07-stats', '07-01', '07-02', async (t, beat) => {
    await beat('07-02', () => t.scrollBy(400, 'scroll'));
  });
});
