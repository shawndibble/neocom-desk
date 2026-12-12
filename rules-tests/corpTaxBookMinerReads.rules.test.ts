import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { characterAuth, createRulesEnv } from './testEnv';

let env: RulesTestEnvironment;

const BOOK = 'corps/98000001';
const COVERAGE = `${BOOK}/feederCoverage/98000002`;
const RECORD = `${BOOK}/feeders/98000002`;
const MINER = 3;
const STRANGER = 4;
const OFFICER = 1;
const OWN_KINDS = [
  'adjustments',
  'writeOffs',
  'declarations',
  'disputes',
  'toleranceExemptions',
  'minerPaid',
];

beforeAll(async () => {
  env = await createRulesEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, COVERAGE), { coveragePeriods: [{ from: '2026-10-01' }] });
    await setDoc(doc(db, RECORD), { status: 'active', payee: { kind: 'character', id: 9 } });
    await setDoc(doc(db, `corpTaxBookBilledBy/char:${MINER}`), { books: { '98000001': 1 } });
    await setDoc(doc(db, `corpTaxBookBilledBy/char:${STRANGER}`), { books: { '98000009': 1 } });
    await setDoc(doc(db, `${BOOK}/officers/char:${OFFICER}`), {
      ownerHash: 'h',
      corporationId: 98000001,
      canView: true,
      expiresAt: Date.now() + 3_600_000,
    });
    for (const kind of OWN_KINDS) {
      await setDoc(doc(db, `${BOOK}/${kind}/mine`), { minerId: 'solo:3', uids: [`char:${MINER}`] });
      await setDoc(doc(db, `${BOOK}/${kind}/theirs`), { minerId: 'solo:4', uids: ['char:4'] });
      await setDoc(doc(db, `${BOOK}/${kind}/old`), { minerId: 'solo:3' });
    }
  });
});

const as = (characterId: number) => characterAuth(env, characterId, 'h').firestore();

describe('moon owner coverage copy', () => {
  it('lets a miner the book bills read it, and list it', async () => {
    await assertSucceeds(getDoc(doc(as(MINER), COVERAGE)));
    await assertSucceeds(getDocs(collection(as(MINER), `${BOOK}/feederCoverage`)));
  });

  it('lets an officer read it', async () => {
    await assertSucceeds(getDoc(doc(as(OFFICER), COVERAGE)));
  });

  it('denies a character another book bills, one with no pointer, and a signed-out client', async () => {
    await assertFails(getDoc(doc(as(STRANGER), COVERAGE)));
    await assertFails(getDoc(doc(as(5), COVERAGE)));
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), COVERAGE)));
  });

  it('still denies the billed miner the feeder record itself', async () => {
    await assertFails(getDoc(doc(as(MINER), RECORD)));
  });

  it.each([OFFICER, MINER])('denies character %i every write', async (id) => {
    await assertFails(setDoc(doc(as(id), COVERAGE), { coveragePeriods: [] }));
    await assertFails(setDoc(doc(as(id), `${BOOK}/feederCoverage/new`), { coveragePeriods: [] }));
    await assertFails(deleteDoc(doc(as(id), COVERAGE)));
  });
});

describe.each(OWN_KINDS)('a Miner’s own %s', (kind) => {
  it('lets the Miner read their own, by query', async () => {
    await assertSucceeds(getDoc(doc(as(MINER), `${BOOK}/${kind}/mine`)));
    await assertSucceeds(
      getDocs(
        query(
          collection(as(MINER), `${BOOK}/${kind}`),
          where('uids', 'array-contains', `char:${MINER}`)
        )
      )
    );
  });

  it("denies another Miner's, one written before uids, and an unfiltered list", async () => {
    await assertFails(getDoc(doc(as(MINER), `${BOOK}/${kind}/theirs`)));
    await assertFails(getDoc(doc(as(MINER), `${BOOK}/${kind}/old`)));
    await assertFails(getDocs(collection(as(MINER), `${BOOK}/${kind}`)));
  });

  it('lets an officer read them all', async () => {
    await assertSucceeds(getDocs(collection(as(OFFICER), `${BOOK}/${kind}`)));
  });

  it('denies every write', async () => {
    await assertFails(setDoc(doc(as(MINER), `${BOOK}/${kind}/mine`), { amount: 0 }));
    await assertFails(setDoc(doc(as(OFFICER), `${BOOK}/${kind}/new`), { amount: 0 }));
  });
});

describe('a Character seen under a new owner (#7376)', () => {
  const seed = (line: Record<string, unknown>, miner: Record<string, unknown>) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `${BOOK}/observed/sold`), { characterId: MINER, ...line });
      await setDoc(doc(db, `${BOOK}/miners/m1`), { characterIds: [MINER, 5], ...miner });
    });

  it('reads the old owner’s line and Miner while its uid is still on them', async () => {
    await seed({ uid: `char:${MINER}` }, { uids: [`char:${MINER}`, 'char:5'] });
    await assertSucceeds(getDoc(doc(as(MINER), `${BOOK}/observed/sold`)));
    await assertSucceeds(getDoc(doc(as(MINER), `${BOOK}/miners/m1`)));
  });

  it('reads neither once the server dropped the uid', async () => {
    await seed({}, { uids: ['char:5'], ownerChangedIds: [MINER] });
    await assertFails(getDoc(doc(as(MINER), `${BOOK}/observed/sold`)));
    await assertFails(getDoc(doc(as(MINER), `${BOOK}/miners/m1`)));
  });
});
