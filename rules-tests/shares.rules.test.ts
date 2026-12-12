import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Timestamp, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { characterAuth, createRulesEnv } from './testEnv';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createRulesEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
});

function survey(payload: Record<string, unknown>) {
  return {
    type: 'survey',
    payload,
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86_400_000),
  };
}

const anon = () => env.unauthenticatedContext().firestore();

describe('anonymous survey share create', () => {
  it('accepts what the client writes', async () => {
    await assertSucceeds(setDoc(doc(anon(), 'shares/abc234'), survey({ v: 1 })));
    await assertSucceeds(
      setDoc(
        doc(anon(), 'shares/abc235'),
        survey({
          v: 1,
          prefill: {
            location: { id: 40161465, name: 'Moon 1' },
            tax: { name: 'Corp', pct: 10 },
            notes: 'n',
          },
        })
      )
    );
    await assertSucceeds(
      setDoc(
        doc(anon(), 'shares/abc236'),
        survey({ v: 1, prefill: { location: { id: null, name: 'Somewhere' } } })
      )
    );
    await assertSucceeds(
      setDoc(
        doc(characterAuth(env, 1, 'h').firestore(), 'shares/abc237'),
        survey({ v: 1, owner: 'Pilot' })
      )
    );
  });

  it('refuses a missing, non-int or out-of-range v', async () => {
    for (const [i, v] of [undefined, '1', 1.5, 0, 101, ['x'.repeat(1000)]].entries()) {
      await assertFails(
        setDoc(doc(anon(), `shares/abd23${i + 2}`), survey(v === undefined ? {} : { v }))
      );
    }
  });

  it('refuses a location id that is not an int', async () => {
    for (const [i, id] of ['x'.repeat(1000), [1, 2], { a: 1 }, 1.5].entries()) {
      await assertFails(
        setDoc(
          doc(anon(), `shares/abe23${i + 2}`),
          survey({ v: 1, prefill: { location: { id, name: 'Moon' } } })
        )
      );
    }
  });
});
