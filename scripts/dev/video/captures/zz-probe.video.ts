import { test } from '@playwright/test';
import { hideSandboxNoise } from '../kit/recorder';
import { openV22 } from '../scenes/v22-fleets/world';

test.setTimeout(300_000);
test('probe', async ({ page }) => {
  await hideSandboxNoise(page);
  await openV22(page, './fleets');
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'New fleet op' }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('radio', { name: /Anyone with the link/ }).click();
  await page.waitForTimeout(800);
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'New rule set' }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: '/tmp/probe1.png' });
  console.log(
    'DLG',
    await page
      .getByRole('dialog')
      .last()
      .locator('input,select,[role=combobox],[role=radio],[role=checkbox],[role=switch]')
      .evaluateAll((els) =>
        els.map(
          (e) =>
            e.tagName +
            ':' +
            (e.getAttribute('aria-label') || e.id || e.getAttribute('name') || '') +
            ':' +
            (e as HTMLInputElement).value
        )
      )
  );
});
