import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { characterAuth, createRulesEnv } from './testEnv';

const PATHS = [
  'fleetOps/op',
  'fleetOps/op/signups/1',
  'fleetOps/op/waitlist/1',
  'fleetOps/op/attendance/record',
];

describe('fleetOps rules', () => {
  let env: RulesTestEnvironment;
  beforeAll(async () => {
    env = await createRulesEnv();
    await env.withSecurityRulesDisabled(async (context) => {
      for (const path of PATHS) {
        await setDoc(doc(context.firestore(), path), { creatorUid: 'char:1' });
      }
    });
  });
  afterAll(() => env.cleanup());

  it('denies every client read and write, even to the creator', async () => {
    const own = characterAuth(env, 1, 'h1').firestore();
    for (const path of PATHS) {
      await assertFails(getDoc(doc(own, path)));
      await assertFails(setDoc(doc(own, path), { creatorUid: 'char:1' }));
    }
  });
});
