import { test } from '@playwright/test';
import { hideSandboxNoise } from '../../recorder';
import { openWorld } from '../world';
import { DRONE_AMP, installD5Danger } from '../mocks/D5-route';
import { installC2Market } from '../mocks/CL-c2';

test.setTimeout(900_000);
const SCENARIOS: [string, { key: string; value: unknown }[]][] = [
  ['shortest', [{ key: 'sync.routePreference', value: 'shortest' }]],
  ['prefer-highsec', [{ key: 'sync.routePreference', value: 'prefer-highsec' }]],
  ['shortest + avoid Tama', [{ key: 'sync.routePreference', value: 'shortest' }, { key: 'sync.avoidedSystemsEnabled', value: true }, { key: 'sync.avoidedSystems', value: [30002813] }]],
  ['prefer-highsec + avoid Tama', [{ key: 'sync.routePreference', value: 'prefer-highsec' }, { key: 'sync.avoidedSystemsEnabled', value: true }, { key: 'sync.avoidedSystems', value: [30002813] }]],
];
for (const [name, settings] of SCENARIOS) {
  test(`fact ${name}`, async ({ page }) => {
    await hideSandboxNoise(page);
    await openWorld(page, `./market/browser?type=${DRONE_AMP}&region=all`, {
      warm: false,
      settings,
      before: async (p) => {
        await installD5Danger(p, []);
        await installC2Market(p);
      },
    });
    await page.getByText(/Sell orders/i).first().waitFor();
    await page.waitForTimeout(4000);
    await page.getByRole('combobox', { name: 'Distance' }).first().click();
    await page.getByRole('option', { name: 'Within 20 jumps' }).click();
    await page.getByText(/Within 20 jumps of Nourvukaiken/).waitFor();
    await page.waitForTimeout(4000);
    const rows = await page.getByRole('region', { name: 'Sell Orders' }).getByRole('row').evaluateAll((els) => els.map((e) => (e.textContent ?? '').replace(/\s+/g, ' ')));
    const seen = new Map<string, string>();
    for (const r of rows) {
      const m = /([A-Za-z-]+ \d+ - (?:Moon \d+)?)/.exec(r);
      const j = /^\D*[\d,]+\s*\d+\s*(\d+)\s/.exec(r);
      if (m && !seen.has(m[1])) seen.set(m[1], r.slice(0, 80));
    }
    console.log(`SCENARIO ${name}`);
    for (const [k, v] of [...seen].filter(([k]) => /Oisio 5 - Moon 6|Tunttaras|Jita 4|Nourvukaiken 3|Hurtoken|Tasti|Eruka|Uminas|Outuni|Josameto/.test(k))) console.log('  ', v);
  });
}
