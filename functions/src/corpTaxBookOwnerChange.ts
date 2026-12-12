import { FieldValue, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { commitInBatches } from './commitInBatches.js';
import { BILLED_BY_COLLECTION, BOOKS_COLLECTION } from './corpTaxBook.js';
import {
  ADJUSTMENTS,
  DECLARATIONS,
  DISMISSALS,
  DISPUTES,
  LATE_NOTICES,
  MINERS,
  MINER_PAID,
  OBSERVED,
  PAYMENTS,
  RUNNING_ACCOUNTS,
  TOLERANCE_EXEMPTIONS,
  WRITE_OFFS,
} from './corpTaxBookVersionKeys.js';
import { PLAYER_CHARACTERS_COLLECTION } from './playerLayerStore.js';
import { uidForCharacter } from './verifyEveToken.js';

const OWNER_CHANGED_IDS = 'ownerChangedIds';
const OWNER_HASH = 'ownerHash';
const NOT_FOUND = 5;
const LINE_COLLECTIONS = [OBSERVED, PAYMENTS];
const READER_COLLECTIONS = [
  PAYMENTS,
  LATE_NOTICES,
  RUNNING_ACCOUNTS,
  DISMISSALS,
  ADJUSTMENTS,
  WRITE_OFFS,
  MINER_PAID,
  TOLERANCE_EXEMPTIONS,
  DECLARATIONS,
  DISPUTES,
];

export type OwnerCheck = 'unbilled' | 'same' | 'stamped' | 'dropped';

export async function noteCharacterOwner(
  db: Firestore,
  characterId: number,
  ownerHash: string
): Promise<OwnerCheck> {
  const pointer = db.collection(BILLED_BY_COLLECTION).doc(uidForCharacter(characterId));
  const snap = await pointer.get();
  if (!snap.exists) return 'unbilled';
  const stored = snap.get(OWNER_HASH) as unknown;
  if (stored === ownerHash) return 'same';
  const held =
    stored ??
    ((await db.collection(PLAYER_CHARACTERS_COLLECTION).doc(String(characterId)).get()).get(
      OWNER_HASH
    ) as unknown);
  const changed = typeof held === 'string' && held !== ownerHash;
  const books = (snap.get('books') ?? {}) as Record<string, unknown>;
  if (changed) await dropCharacterReads(db, characterId, Object.keys(books));
  await pointer.set({ [OWNER_HASH]: ownerHash }, { merge: true });
  return changed ? 'dropped' : 'stamped';
}

async function dropCharacterReads(
  db: Firestore,
  characterId: number,
  corporationIds: readonly string[]
): Promise<void> {
  const uid = uidForCharacter(characterId);
  const patches = new Map<string, { ref: DocumentReference; patch: Record<string, unknown> }>();
  const patch = (ref: DocumentReference, fields: Record<string, unknown>) => {
    const held = patches.get(ref.path);
    if (held) Object.assign(held.patch, fields);
    else patches.set(ref.path, { ref, patch: { ...fields } });
  };
  for (const corporationId of corporationIds) {
    const book = db.collection(BOOKS_COLLECTION).doc(corporationId);
    const [lines, readers, miners] = await Promise.all([
      Promise.all(
        LINE_COLLECTIONS.map((n) => book.collection(n).where('uid', '==', uid).select().get())
      ),
      Promise.all(
        READER_COLLECTIONS.map((n) =>
          book.collection(n).where('uids', 'array-contains', uid).select().get()
        )
      ),
      book.collection(MINERS).where('characterIds', 'array-contains', characterId).select().get(),
    ]);
    for (const d of lines.flatMap((s) => s.docs)) patch(d.ref, { uid: FieldValue.delete() });
    for (const d of readers.flatMap((s) => s.docs))
      patch(d.ref, { uids: FieldValue.arrayRemove(uid) });
    for (const d of miners.docs)
      patch(d.ref, {
        uids: FieldValue.arrayRemove(uid),
        [OWNER_CHANGED_IDS]: FieldValue.arrayUnion(characterId),
      });
  }
  const writes = [...patches.values()];
  try {
    await commitInBatches(
      db,
      writes.map(
        ({ ref, patch: fields }) =>
          (batch) =>
            batch.update(ref, fields)
      )
    );
  } catch {
    for (const { ref, patch: fields } of writes) {
      await ref.update(fields).catch((e: unknown) => {
        if ((e as { code?: number }).code !== NOT_FOUND) throw e;
      });
    }
  }
}
