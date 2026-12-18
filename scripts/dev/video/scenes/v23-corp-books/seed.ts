import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { CHARACTER_ID } from '../../../../../e2e/support/fixtureData';
import { DAY_MS } from '../../../../../src/lib/age';
import { emulatorPorts } from '../../world/firebase';
import { CORS } from '../../world/firebaseRoutes';
import { CORPORATION } from '../../world/cast';
import { SCENE_AT } from './data';
import { LISK, MEMBERS, TOVAN } from './world';

const require = createRequire(
  fileURLToPath(new URL('../../../../../functions/package.json', import.meta.url))
);
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const iso = (ms: number) => new Date(ms).toISOString();

export const GROUPS = (() => {
  const dark = MEMBERS.filter((m) => m.darkDays >= 31 && m.id !== LISK.id);
  const active = MEMBERS.filter((m) => m.darkDays <= 6 && m.id !== CHARACTER_ID).slice(10);
  const pairs = dark.slice(0, 22).map((alt, i) => ({ main: active[i]!, alt }));
  return pairs;
})();

export async function seedKilnBook(): Promise<void> {
  process.env.FIRESTORE_EMULATOR_HOST = `127.0.0.1:${emulatorPorts(process.env).firestore}`;
  if (getApps().length === 0) initializeApp({ projectId: 'demo-neocom-desk' });
  const db = getFirestore();
  const corp = db.collection('corps').doc(String(CORPORATION.id));
  await fetch(
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/demo-neocom-desk/databases/(default)/documents`,
    { method: 'DELETE' }
  );
  const batch = db.batch();
  batch.set(corp, {
    hubId: 'jita',
    oreForm: 'compressed',
    graceHours: 6,
    overdueDays: 14,
    divisions: [1],
    cadence: { kind: 'monthly' },
    startDate: iso(SCENE_AT - 120 * DAY_MS).slice(0, 10),
    structureExpiryHours: {},
    rates: [{ scope: 'corp', pct: 5, effectiveFrom: iso(SCENE_AT - 120 * DAY_MS).slice(0, 10) }],
    corporationId: CORPORATION.id,
    active: true,
    ownerCharacterId: CHARACTER_ID,
    createdAt: SCENE_AT - 120 * DAY_MS,
    createdBy: CHARACTER_ID,
    lastSync: {
      at: SCENE_AT - 3_600_000,
      byCharacterId: CHARACTER_ID,
      byName: 'Arden Kessil',
      gaps: [],
    },
    schemaVersion: 1,
  });
  const miner = (id: string, main: number, ids: number[], ago: number) => ({
    id,
    characterIds: ids,
    mainCharacterId: main,
    pendingConfirmation: [],
    officerClaimed: [],
    provenCharacterIds: [],
    confirmedCharacterIds: [],
    createdAt: iso(SCENE_AT - ago * DAY_MS),
    uids: ids.map((x) => `char:${x}`),
  });
  batch.set(
    corp.collection('miners').doc('m-tovan'),
    miner('m-tovan', TOVAN.id, [TOVAN.id, LISK.id], 60)
  );
  GROUPS.forEach(({ main, alt }, i) =>
    batch.set(
      corp.collection('miners').doc(`m-${i}`),
      miner(`m-${i}`, main.id, [main.id, alt.id], 20 + i)
    )
  );
  await batch.commit();
}

export async function installTaxBookCall(page: Page): Promise<void> {
  await page.route('**/corpTaxBookCall', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = (request.postDataJSON() as { data?: { action?: string } } | null)?.data;
    const answer =
      body?.action === 'verifyCorpOfficerCallable'
        ? {
            corporationId: CORPORATION.id,
            isCeo: true,
            isDirector: true,
            isStationManager: true,
            canView: true,
            canEdit: true,
            bookActive: true,
            expiresAt: SCENE_AT + 86_400_000,
          }
        : undefined;
    if (answer === undefined) console.log('UNANSWERED CALLABLE', body?.action);
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify(
        answer === undefined
          ? { error: { status: 'UNIMPLEMENTED', message: String(body?.action) } }
          : { result: answer }
      ),
    });
  });
}
