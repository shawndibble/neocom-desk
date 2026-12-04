import { createRequire } from 'node:module';
import { worldNow } from '../../world/clock';
import { chunk } from '../../../../../src/lib/chunk';
import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';
import { emulatorPorts } from '../../world/firebase';
import { fileURLToPath } from 'node:url';
import { libraryHash } from '../../../../../src/engine/communities/sharedLibrary';
import { encodePlanEntries } from '../../../../../src/engine/communities/sharedPlans';
import {
  BUYBACK_HUB,
  BUYBACK_RATE,
  COMMUNITY_ID,
  COMMUNITY_NAME,
  INVITE_CODE,
  LIBRARY,
  MEMBERS,
  MTU_BPO,
  P_ARDEN,
  P_BRANN,
  P_JUNO,
  P_RHEA,
  P_SELA,
  PLAN_ENTRIES,
  PLAN_ID,
  PLAN_NAME,
  FIT_NAME,
  gilaFitCode,
  skillId,
  typeId,
  uidOf,
  type Pilot,
} from './data';

const require = createRequire(
  fileURLToPath(new URL('../../../../../functions/package.json', import.meta.url))
);
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');

export const EMULATOR = `127.0.0.1:${emulatorPorts(process.env).firestore}`;
export const PROJECT = 'demo-neocom-desk';

export function adminDb() {
  process.env.FIRESTORE_EMULATOR_HOST = EMULATOR;
  if (getApps().length === 0) initializeApp({ projectId: PROJECT });
  return getFirestore();
}

export const communityDoc = () => adminDb().collection('communities').doc(COMMUNITY_ID);
export const ts = (ms: number) => Timestamp.fromMillis(ms);

export const IDS = {
  brannBuyback: 'req-brann-buyback',
  selaAmmo: 'req-sela-ammo',
  rheaPaste: 'req-rhea-paste',
};

function bpItems(pilot: Pilot) {
  return (LIBRARY[pilot.id] ?? []).map((b) => ({
    typeId: typeId(b.name),
    me: b.me,
    te: b.te,
    runs: b.runs,
    locationName: b.at.station,
    systemName: b.at.system,
  }));
}

export interface SeedOptions {
  arden?: { planShared?: boolean };
}

export async function seedCircle(options: SeedOptions = {}): Promise<void> {
  const db = adminDb();
  const now = worldNow();
  await fetch(`http://${EMULATOR}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
    method: 'DELETE',
  });
  const writes: [unknown, Record<string, unknown>][] = [];
  const put = (ref: unknown, data: Record<string, unknown>) => writes.push([ref, data]);
  const community = communityDoc();
  put(community, {
    name: COMMUNITY_NAME,
    adminUid: uidOf(P_ARDEN),
    inviteCode: INVITE_CODE,
    memberCount: MEMBERS.length,
    createdAt: now - 40 * DAY_MS,
  });
  const joined: Record<number, number> = {
    [P_ARDEN.id]: 40,
    [P_RHEA.id]: 38,
    [P_SELA.id]: 31,
    [P_BRANN.id]: 26,
    [P_JUNO.id]: 7,
  };
  for (const p of MEMBERS) {
    const items = bpItems(p);
    const joinedAt = now - joined[p.id]! * DAY_MS;
    put(db.collection('characters').doc(uidOf(p)).collection('communities').doc(COMMUNITY_ID), {
      ownerHash: p.ownerHash,
      communityId: COMMUNITY_ID,
      joinedAt,
    });
    put(community.collection('members').doc(uidOf(p)), {
      ownerHash: p.ownerHash,
      characterName: p.name,
      joinedAt,
      ...(items.length > 0
        ? {
            pushedAt: ts(now - 2 * DAY_MS),
            chunkCount: 1,
            ...(p.id === P_ARDEN.id ? {} : { libraryHash: libraryHash(items) }),
          }
        : {}),
    });
    if (items.length > 0)
      put(community.collection('members').doc(uidOf(p)).collection('library').doc('0'), {
        ownerHash: p.ownerHash,
        items,
      });
  }

  const code = await gilaFitCode();
  put(community.collection('fittings').doc(`${uidOf(P_SELA)}~saved-circle-gila`), {
    ownerHash: P_SELA.ownerHash,
    ownerUid: uidOf(P_SELA),
    source: 'saved',
    name: FIT_NAME,
    hull: 'Gila',
    code,
    updatedAt: ts(now - 3 * DAY_MS),
  });

  if (options.arden?.planShared) await writePlanShare(put, community, now);

  const line = (name: string, quantity: number) => ({
    typeId: typeId(name),
    name,
    quantity,
    kind: 'item',
  });
  put(community.collection('itemRequests').doc(IDS.selaAmmo), {
    ownerUid: uidOf(P_SELA),
    ownerHash: P_SELA.ownerHash,
    ownerName: P_SELA.name,
    location: 'Nourvukaiken, Lonetrek',
    terms: '',
    lines: [line('Scourge Fury Heavy Missile', 20_000), line('Hammerhead II', 10)],
    notify: { app: true, mail: false },
    createdAt: now - 3 * DAY_MS,
    lastActivityAt: now - 3 * DAY_MS,
    closed: false,
    expiresAt: now + 27 * DAY_MS,
  });
  put(community.collection('itemRequests').doc(IDS.rheaPaste), {
    ownerUid: uidOf(P_RHEA),
    ownerHash: P_RHEA.ownerHash,
    ownerName: P_RHEA.name,
    location: 'Tunttaras, Lonetrek',
    terms: 'Delivered by contract',
    lines: [line('Nanite Repair Paste', 400)],
    notify: { app: true, mail: false },
    createdAt: now - 2 * DAY_MS,
    lastActivityAt: now - 2 * DAY_MS,
    closed: false,
    expiresAt: now + 28 * DAY_MS,
  });
  put(community.collection('itemRequests').doc(IDS.brannBuyback), {
    ownerUid: uidOf(P_BRANN),
    ownerHash: P_BRANN.ownerHash,
    ownerName: P_BRANN.name,
    location: 'Hykkota, The Forge',
    terms: '',
    lines: [],
    notify: { app: true, mail: false },
    createdAt: now - 12 * DAY_MS,
    lastActivityAt: now - 12 * DAY_MS,
    closed: false,
    standing: true,
    rate: BUYBACK_RATE,
    rateBasis: 'buy',
    hubId: BUYBACK_HUB,
    buyerCharacterId: P_BRANN.id,
    buyLines: [{ kind: 'group', group: 'salvage' }],
  });
  put(community.collection('boardVersion').doc('current'), { stamp: ts(now - HOUR_MS) });

  for (const part of chunk(writes, 400)) {
    const batch = db.batch();
    for (const [r, data] of part) batch.set(r, data);
    await batch.commit();
  }
}

async function writePlanShare(
  put: (ref: unknown, data: Record<string, unknown>) => void,
  community: ReturnType<typeof communityDoc>,
  now: number
) {
  const entries = encodePlanEntries(
    PLAN_ENTRIES.map(([name, targetLevel]) => ({ skillTypeID: skillId(name), targetLevel }))
  );
  put(community.collection('skillPlans').doc(`${uidOf(P_ARDEN)}~${PLAN_ID}`), {
    ownerHash: P_ARDEN.ownerHash,
    ownerUid: uidOf(P_ARDEN),
    name: PLAN_NAME,
    entries,
    sourceUpdatedAt: now - 2 * DAY_MS,
    updatedAt: ts(now - 2 * DAY_MS),
  });
}

export async function sharePlanAsArden(): Promise<void> {
  const db = adminDb();
  const writes: [unknown, Record<string, unknown>][] = [];
  await writePlanShare((r, d) => writes.push([r, d]), communityDoc(), worldNow());
  for (const [r, d] of writes) await (r as { set: (d: unknown) => Promise<unknown> }).set(d);
  void db;
}

export async function seedBrannPledge(delivered = false): Promise<void> {
  const db = adminDb();
  const requests = communityDoc().collection('itemRequests');
  const snap = await requests.where('ownerUid', '==', uidOf(P_ARDEN)).get();
  const mtu = snap.docs.find((d: { get: (field: string) => unknown }) =>
    (d.get('lines') as { typeId: number }[]).some((l) => l.typeId === MTU_BPO)
  );
  if (!mtu) throw new Error('V11: no MTU request to pledge on');
  await mtu.ref
    .collection('pledges')
    .doc(uidOf(P_BRANN))
    .set({
      ownerHash: P_BRANN.ownerHash,
      communityId: COMMUNITY_ID,
      lines: {
        0: {
          quantity: 1,
          delivered: delivered ? 1 : 0,
          contractIds: delivered ? [162_004_417] : [],
          ...(delivered ? { auto: 1, through: worldNow() } : {}),
        },
      },
      updatedAt: Timestamp.now(),
    });
  await mtu.ref.update({ lastActivityAt: worldNow() });
  await communityDoc()
    .collection('boardVersion')
    .doc('current')
    .set({ stamp: Timestamp.now() }, { merge: true });
  void db;
}

export async function seedArdenMtuRequest(): Promise<void> {
  const now = worldNow();
  await communityDoc()
    .collection('itemRequests')
    .doc('req-arden-mtu')
    .set({
      ownerUid: uidOf(P_ARDEN),
      ownerHash: P_ARDEN.ownerHash,
      ownerName: P_ARDEN.name,
      location: '',
      terms: '',
      lines: [{ typeId: MTU_BPO, name: 'Mobile Tractor Unit Blueprint', quantity: 1, kind: 'bpc' }],
      notify: { app: true, mail: false },
      createdAt: now - 8 * HOUR_MS,
      lastActivityAt: now - 8 * HOUR_MS,
      closed: false,
      expiresAt: now + 29 * DAY_MS,
    });
}
