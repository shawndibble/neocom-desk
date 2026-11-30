/**
 * V7: seeds Orebound Collective's Corp Tax Book into the Firestore emulator as Arden (a Guest of the
 * book) reads it: the book, his billed-by pointer and today's observed mining at Orebound Refinery.
 * Wipes the emulator first. Payments land later through `sendToOrebound`.
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ARDEN_ID, DAY, HOUR, MINED_TODAY, MOON, OREBC, REFINERY, SAREKUWA, TODAY, at } from './V7-data';

const require = createRequire(fileURLToPath(new URL('../../../../../functions/package.json', import.meta.url)));
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const EMULATOR = '127.0.0.1:8080';
const PROJECT = 'demo-neocom-desk';
const HFIND = 98_000_001;

function db() {
  process.env.FIRESTORE_EMULATOR_HOST = EMULATOR;
  if (getApps().length === 0) initializeApp({ projectId: PROJECT });
  return getFirestore();
}

const iso = (ms: number) => new Date(ms).toISOString();

export async function seedOrebound(): Promise<void> {
  const firestore = db();
  await fetch(`http://${EMULATOR}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  const now = at(18, 40);
  const start = iso(now - 40 * DAY).slice(0, 10);
  const book = firestore.collection('corps').doc(String(OREBC.id));
  const batch = firestore.batch();
  batch.set(book, {
    hubId: 'jita', oreForm: 'raw', graceHours: 6, overdueDays: 14, divisions: [1], cadence: { kind: 'monthly' },
    startDate: start, structureExpiryHours: {},
    rates: [{ scope: 'corp', pct: 10, effectiveFrom: start }],
    corporationId: OREBC.id, active: true, ownerCharacterId: 95_400_099, createdAt: now - 40 * DAY, createdBy: 95_400_099,
    lastSync: { at: now - HOUR, byCharacterId: 95_400_099, byName: 'Kestrel Dunmore', gaps: [] }, schemaVersion: 1,
  });
  batch.set(firestore.collection('corpTaxBookBilledBy').doc(`char:${ARDEN_ID}`), { books: { [String(OREBC.id)]: now - DAY } });
  for (const ore of MINED_TODAY) {
    const row = {
      structureId: REFINERY.id, characterId: ARDEN_ID, recordedCorporationId: HFIND, typeId: ore.typeId, date: TODAY,
      quantity: ore.quantity, cachedAt: iso(at(18, 30)), solarSystemId: SAREKUWA, moonId: MOON.id,
    };
    batch.set(book.collection('observed').doc(`${ARDEN_ID}_${ore.typeId}_${TODAY}_${REFINERY.id}`), { ...row, uid: `char:${ARDEN_ID}` });
  }
  await batch.commit();
}

export async function sendToOrebound(amount: number, reason: string): Promise<void> {
  const firestore = db();
  const when = at(7, 5, 29);
  await firestore.collection('corps').doc(String(OREBC.id)).collection('payments').doc('j1_7000000001').set({
    id: 'j1_7000000001', source: 'donation', characterId: ARDEN_ID, uid: `char:${ARDEN_ID}`, amount, at: iso(when), division: 1,
    reason, minerId: `solo:${ARDEN_ID}`,
  });
  await firestore.collection('corps').doc(String(OREBC.id)).update({ lastSync: { at: when + HOUR / 2, byCharacterId: 95_400_099, byName: 'Kestrel Dunmore', gaps: [] } });
}

export async function syncOrebound(when: number): Promise<void> {
  await db().collection('corps').doc(String(OREBC.id)).update({ lastSync: { at: when, byCharacterId: 95_400_099, byName: 'Kestrel Dunmore', gaps: [] } });
}
