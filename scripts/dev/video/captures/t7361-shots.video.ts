import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { signInAndGoto } from '../../../../e2e/support/authSeed';
import { CHARACTER_ID, SCOPES } from '../../../../e2e/support/fixtureData';
import { nameOf } from '../../../../e2e/support/taxBook/identities';
import {
  DAY_TAX,
  ROOK,
  ROOK_PAYEE_ID,
  assignment,
  installPilotEsi,
  journalDonation,
  payeeRecord,
  paymentLink,
  personalLedger,
  seedPersonal,
} from '../../../../e2e/support/taxBook/personalSeed';
import { installMockedNetwork } from '../../../../e2e/support/testBase';
import { pullCursorKey } from '../../../../src/sync/localBookkeeping';

test.setTimeout(600_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7361-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;

const STRANGER = 98000777;
const DEAD = 'p-deleted';
const DAYS = [6, 5];

async function open(page: Page, baseURL: string) {
  await installMockedNetwork(page, baseURL);
  await installPilotEsi(page, {
    characterId: CHARACTER_ID,
    mining: personalLedger(DAYS),
    journal: [
      journalDonation({ refId: 7361, from: CHARACTER_ID, to: STRANGER, amount: DAY_TAX, back: 1 }),
    ],
    names: nameOf,
  });
  await page.route('https://esi.evetech.net/**/universe/names**', (route) => {
    const ids = route.request().postDataJSON() as number[];
    if (!ids.includes(STRANGER)) return route.fallback();
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
  });
  await signInAndGoto(page, './mining/tax', SCOPES, [
    { key: pullCursorKey(CHARACTER_ID, 'payees'), value: Date.now() },
  ]);
  const selected = (name: string) => page.getByRole('tab', { name, selected: true });
  await selected('Tax').waitFor();
  await seedPersonal(page, {
    payees: [
      payeeRecord({
        id: ROOK_PAYEE_ID,
        characterId: CHARACTER_ID,
        name: ROOK.name,
        entityId: ROOK.id,
      }),
    ],
    assignments: DAYS.map((back) => assignment({ characterId: CHARACTER_ID, payeeId: DEAD, back })),
    links: [
      paymentLink({
        characterId: CHARACTER_ID,
        payeeId: DEAD,
        refId: 7361,
        amount: DAY_TAX,
        paidBack: 1,
      }),
    ],
  });
  await page.getByRole('tab', { name: 'Overview' }).click();
  await selected('Overview').waitFor();
  await page.getByRole('tab', { name: 'Tax' }).click();
  await selected('Tax').waitFor();
  await page.getByRole('button', { name: /things? needs? attention/ }).click();
  await page.getByText(/Couldn't look up the name/).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1000);
}

test('name lookup failed', async ({ page, baseURL }) => {
  await open(page, baseURL!);
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/01-name-lookup-failed-${name}.png`, scale: 'css' });
  }
});
