import { collection, deleteDoc, doc, getDocs, type Firestore } from 'firebase/firestore/lite';
import { db } from '@/db';
import { getSyncFirestore } from './firebaseApp';
import { callRouted } from './routedCallable';
import { ensureSignedIn } from './syncAuth';
import { REMOTE_COLLECTION_NAMES } from './syncedCollections';

async function deleteAllDocs(firestore: Firestore, uid: string, name: string): Promise<void> {
  const col = collection(firestore, 'characters', uid, name);
  const snapshot = await getDocs(col);
  await Promise.all(snapshot.docs.map((d) => deleteDoc(doc(col, d.id))));
}

async function purgeOwnFleetOps(characterId: number): Promise<void> {
  const published = await db.fleetOps
    .where('characterId')
    .equals(characterId)
    .filter((op) => op.server !== undefined && ['link', 'alliance'].includes(op.audience.kind))
    .count();
  try {
    await callRouted('purgeMyFleetOpsCallable', {}, characterId);
  } catch (error) {
    if (published > 0) throw error;
  }
}

export async function purgeCharacterRemoteData(characterId: number): Promise<void> {
  const uid = await ensureSignedIn(characterId);
  const firestore = getSyncFirestore(characterId);
  for (const name of REMOTE_COLLECTION_NAMES) {
    await deleteAllDocs(firestore, uid, name);
  }
  await purgeOwnFleetOps(characterId);
}
