import type { DocumentReference, Firestore, Transaction } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { signedInCharacter, type Caller } from './actorAuth.js';
import { chunk, IN_QUERY_LIMIT } from './chunk.js';
import { CHARACTER_COMMUNITIES_COLLECTION, MAX_COMMUNITIES_PER_CHARACTER } from './communities.js';
import { isCurrentMember } from './communitiesStore.js';
import { claimsFor } from './fleetClaims.js';
import {
  attendanceRef,
  claimsCollection,
  clearClaims,
  clearList,
  listCollection,
  nextStamp,
  opRef,
  union,
} from './fleetOpsDocs.js';
import { endedAtOf, inFleetNow } from './fleetModel.js';
import type { LossClaim } from './fleetReimbursement.js';
import type { NameLookup } from './fleetOpsEsi.js';
import {
  FLEET_OPS_COLLECTION,
  FLEET_OP_LIMITS,
  FLEET_SERVER_KEEP_MS,
  accessFor,
  audienceKeyOf,
  bossRights,
  closeAt,
  closeTimes,
  creatorRights,
  linkView,
  opView,
  ownedByCorpOrCommunity,
  type FleetCloseChange,
  type FleetList,
  type FleetOpHeader,
  type ManageChange,
  type SharedAttendance,
  type SharedAudience,
  type SharedEntry,
  type SharedOpView,
  type SharedShip,
  type StoredFleetOp,
} from './fleetOps.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { MINUTE_MS } from './timeConstants.js';
import type { EveTokenClaims } from './verifyEveToken.js';

export interface FleetViewer {
  uid: string;
  characterId: number;
  ownerHash: string;
  accessToken?: string;
  claims?: EveTokenClaims;
}

export type OfficerCheck = (viewer: FleetViewer, corporationId: number) => Promise<boolean>;

export interface FleetDeps {
  db: Firestore;
  now: () => number;
  affiliations: AffiliationLookup;
  characterNames: NameLookup;
  isOfficer: OfficerCheck;
}

export interface FleetListResult {
  ops: SharedOpView[];
  unchanged: string[];
  deleted: string[];
}

const CLOCK_SKEW_MS = 10 * MINUTE_MS;
const RESPONSE_BUDGET_CHARS = 5_000_000;

const countField = (list: FleetList) => (list === 'signup' ? 'signUpCount' : 'waitingCount');

export const gone = () => new HttpsError('not-found', 'Fleet Op not found', { reason: 'no-op' });
export const denied = () =>
  new HttpsError('permission-denied', 'This Fleet Op is not yours to change', {
    reason: 'not-yours',
  });
export const refused = (message: string, reason: string) =>
  new HttpsError('failed-precondition', message, { reason });
const full = (message: string, reason: string) =>
  new HttpsError('resource-exhausted', message, { reason });

export const viewerOfCaller = (caller: Caller): FleetViewer => ({
  uid: caller.uid,
  ownerHash: caller.ownerHash,
  characterId: signedInCharacter(caller),
});

export async function liveOp(tx: Transaction, ref: DocumentReference): Promise<StoredFleetOp> {
  const op = (await tx.get(ref)).data() as StoredFleetOp | undefined;
  if (!op || op.deletedAt !== null) throw gone();
  return op;
}

export async function isAudienceMember(
  deps: FleetDeps,
  viewer: FleetViewer,
  audience: SharedAudience
): Promise<boolean> {
  if (audience.kind === 'link') return false;
  if (audience.kind === 'community') return isCurrentMember(deps.db, audience.id!, viewer);
  const found = (await deps.affiliations([viewer.characterId])).get(viewer.characterId);
  const id = audience.kind === 'corp' ? found?.corporationId : found?.allianceId;
  return id !== null && id !== undefined && String(id) === audience.id;
}

export async function characterName(deps: FleetDeps, ids: readonly number[]) {
  const names = await deps.characterNames(ids);
  return (id: number): string => {
    const name = names.get(id);
    if (name === undefined) throw new HttpsError('unavailable', 'ESI sent no Character name');
    return name;
  };
}

async function readOp(deps: FleetDeps, opId: string): Promise<StoredFleetOp> {
  const op = (await opRef(deps.db, opId).get()).data() as StoredFleetOp | undefined;
  if (!op || op.deletedAt !== null) throw gone();
  return op;
}

async function assertUnderQuota(deps: FleetDeps, uid: string): Promise<void> {
  const mine = await deps.db
    .collection(FLEET_OPS_COLLECTION)
    .where('creatorUid', '==', uid)
    .where('visibleUntil', '>', deps.now())
    .orderBy('visibleUntil', 'desc')
    .limit(FLEET_OP_LIMITS.listPerQuery)
    .select('deletedAt')
    .get();
  if (
    mine.docs.filter((d) => d.get('deletedAt') === null).length >= FLEET_OP_LIMITS.openOpsPerCreator
  ) {
    throw full('Too many open Fleet Ops', 'too-many-ops');
  }
}

export async function publishFleetOp(
  deps: FleetDeps,
  caller: Caller,
  input: { opId: string; create: boolean; base: number | null; header: FleetOpHeader }
): Promise<{ updatedAt: number; headerStamp: number }> {
  const viewer = viewerOfCaller(caller);
  const { opId, header } = input;
  const ref = opRef(deps.db, opId);
  const before = (await ref.get()).data() as StoredFleetOp | undefined;
  const audienceKey = audienceKeyOf(header.audience);
  const member = await isAudienceMember(deps, viewer, header.audience);
  const keeps = before?.audienceKey === audienceKey;
  if (
    !member &&
    header.audience.kind !== 'link' &&
    !(keeps && header.audience.kind === 'alliance')
  ) {
    throw new HttpsError('permission-denied', 'You are not in this audience', {
      reason: 'not-in-audience',
    });
  }
  if (!before && !input.create) throw gone();
  if (!before || before.deletedAt !== null) await assertUnderQuota(deps, caller.uid);
  const names = await characterName(deps, [viewer.characterId, header.bossId]);

  const { updatedAt, closed } = await deps.db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data() as StoredFleetOp | undefined;
    if (!held && !input.create) throw gone();
    if (held) {
      if (held.creatorUid !== caller.uid || held.creatorOwnerHash !== caller.ownerHash) {
        throw denied();
      }
      if (held.deletedAt !== null) {
        if (!input.create) throw refused('This Fleet Op was deleted', 'deleted');
      } else {
        if (ownedByCorpOrCommunity(held.audience) && held.audienceKey !== audienceKey) {
          throw refused('A corporation or Community op keeps its audience', 'audience-fixed');
        }
        if (!input.create && input.base !== held.headerStamp) {
          throw refused('This Fleet Op has changed since you last read it', 'stale');
        }
      }
    }
    const live = held?.deletedAt === null ? held : undefined;
    const isClosed = header.endedAt !== null;
    const stamp = nextStamp(deps.now(), held?.updatedAt);
    const tracked = live !== undefined && live.lastReadAt !== null;
    const startedAt = header.startedAt ?? (tracked ? live.startedAt : null);
    const reopened = !isClosed && (live?.endedAt ?? null) !== null;
    const reopenedAt = reopened ? deps.now() : (live?.reopenedAt ?? null);
    const next: StoredFleetOp = {
      ...header,
      startedAt,
      reopenedAt,
      id: opId,
      creatorUid: caller.uid,
      creatorOwnerHash: caller.ownerHash,
      creatorId: viewer.characterId,
      creatorName: names(viewer.characterId),
      bossName: names(header.bossId),
      audienceKey,
      watcherIds: union(held?.watcherIds ?? [], [viewer.characterId, header.bossId]),
      attendeeIds: live?.attendeeIds ?? [],
      rosterIds: isClosed ? [] : (live?.rosterIds ?? []),
      signUpCount: live?.signUpCount ?? 0,
      waitingCount: live?.waitingCount ?? 0,
      lastReadAt: live?.lastReadAt ?? null,
      ...closeTimes(
        { startedAt, endedAt: header.endedAt, reopenedAt },
        live?.lastReadAt ?? null,
        deps.now()
      ),
      deletedAt: null,
      updatedAt: stamp,
      headerStamp: stamp,
    };
    tx.set(ref, next);
    return { updatedAt: stamp, closed: isClosed };
  });
  if (closed) await clearList(deps.db, ref, 'waitlist');
  return { updatedAt, headerStamp: updatedAt };
}

export async function setFleetEntry(
  deps: FleetDeps,
  caller: Caller,
  input: { opId: string; list: FleetList; entry: SharedShip | null }
): Promise<void> {
  const viewer = viewerOfCaller(caller);
  const { characterId } = viewer;
  const ref = opRef(deps.db, input.opId);
  const before = await readOp(deps, input.opId);
  const entryRef = listCollection(ref, input.list).doc(String(characterId));
  const mayJoin =
    input.entry !== null &&
    (before.audience.kind === 'link' || (await isAudienceMember(deps, viewer, before.audience)));
  if (input.entry !== null && !mayJoin) throw gone();
  const name = input.entry === null ? null : await characterName(deps, [characterId]);
  const limit = input.list === 'signup' ? FLEET_OP_LIMITS.signUps : FLEET_OP_LIMITS.waiting;

  await deps.db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    const existing = await tx.get(entryRef);
    const count = op[countField(input.list)];
    const stamp = nextStamp(deps.now(), op.updatedAt);
    if (input.entry === null) {
      if (!existing.exists) return;
      tx.delete(entryRef);
      tx.update(ref, { [countField(input.list)]: Math.max(0, count - 1), updatedAt: stamp });
      return;
    }
    if (op.audienceKey !== before.audienceKey) throw gone();
    if (endedAtOf(op, op.lastReadAt, deps.now()) !== null) {
      throw refused('This Fleet Op is over', 'over');
    }
    if (input.list === 'signup' && !op.takesSignUps) {
      throw refused('This Fleet Op takes no sign-ups', 'no-sign-ups');
    }
    if (input.list === 'waitlist' && (!op.hasWaitlist || op.startedAt === null)) {
      throw refused('This Fleet Op has no open waitlist', 'no-waitlist');
    }
    if (!existing.exists && count >= limit) throw full('This list is full', 'list-full');
    const entry: SharedEntry = {
      ...input.entry,
      characterId,
      name: name!(characterId),
      at: existing.exists ? Number(existing.get('at')) : deps.now(),
    };
    tx.set(entryRef, entry);
    tx.update(ref, {
      [countField(input.list)]: existing.exists ? count : count + 1,
      watcherIds: union(op.watcherIds, [characterId]),
      updatedAt: stamp,
    });
  });
}

export async function manageFleetEntry(
  deps: FleetDeps,
  caller: Caller,
  input: { opId: string; list: FleetList; characterId: number; change: ManageChange }
): Promise<void> {
  const viewer = viewerOfCaller(caller);
  const ref = opRef(deps.db, input.opId);
  const before = await readOp(deps, input.opId);
  const member = await isAudienceMember(deps, viewer, before.audience);
  const entryRef = listCollection(ref, input.list).doc(String(input.characterId));
  await deps.db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    const manages = creatorRights(op, [caller], member) || bossRights(op, [viewer.characterId]);
    if (!manages) throw denied();
    const existing = await tx.get(entryRef);
    if (!existing.exists) return;
    const stamp = nextStamp(deps.now(), op.updatedAt);
    const { change } = input;
    if (change.kind === 'remove') {
      tx.delete(entryRef);
      tx.update(ref, {
        [countField(input.list)]: Math.max(0, op[countField(input.list)] - 1),
        updatedAt: stamp,
      });
      return;
    }
    tx.update(entryRef, change.kind === 'role' ? { role: change.role } : { at: change.at });
    tx.update(ref, { updatedAt: stamp });
  });
}

export async function uploadFleetAttendance(
  deps: FleetDeps,
  caller: Caller,
  input: { opId: string; fleetId: number | null; attendance: SharedAttendance }
): Promise<{ stored: boolean }> {
  const viewer = viewerOfCaller(caller);
  const ref = opRef(deps.db, input.opId);
  const before = await readOp(deps, input.opId);
  const member = await isAudienceMember(deps, viewer, before.audience);
  const { attendance } = input;
  if (attendance.lastReadAt! > deps.now() + CLOCK_SKEW_MS) {
    throw new HttpsError('invalid-argument', 'The reading is in the future');
  }
  return deps.db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    if (!creatorRights(op, [caller], member) && !bossRights(op, [viewer.characterId])) {
      throw denied();
    }
    if (op.endedAt !== null && op.endedAt + FLEET_SERVER_KEEP_MS <= deps.now()) {
      throw refused('This Fleet Op ended too long ago', 'too-old');
    }
    if (op.lastReadAt !== null && op.lastReadAt >= attendance.lastReadAt!) {
      return { stored: false };
    }
    writeAttendance(tx, ref, op, input.fleetId, attendance, deps.now());
    return { stored: true };
  });
}

function writeAttendance(
  tx: Transaction,
  ref: DocumentReference,
  op: StoredFleetOp,
  fleetId: number | null,
  attendance: SharedAttendance,
  now: number
): void {
  const seen = attendance.pilots.map((p) => p.characterId);
  tx.set(attendanceRef(ref), attendance);
  const startedAt =
    op.startedAt ??
    Math.min(
      attendance.lastReadAt!,
      ...attendance.pilots.flatMap((p) => p.spans.map((s) => s.from))
    );
  const stamp = nextStamp(now, op.updatedAt);
  tx.update(ref, {
    startedAt,
    headerStamp: op.startedAt === null ? stamp : op.headerStamp,
    lastReadAt: attendance.lastReadAt,
    fleetId: fleetId ?? op.fleetId,
    rosterIds: op.endedAt === null ? inFleetNow(attendance) : [],
    attendeeIds: union(op.attendeeIds, seen),
    watcherIds: union(op.watcherIds, seen),
    ...closeTimes({ ...op, startedAt }, attendance.lastReadAt, now),
    updatedAt: stamp,
  });
}

export async function recordServerAttendance(
  db: Firestore,
  now: number,
  input: { opId: string; fleetId: number; attendance: SharedAttendance }
): Promise<{ stored: boolean }> {
  const ref = opRef(db, input.opId);
  return db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    if (op.endedAt !== null) return { stored: false };
    if (op.lastReadAt !== null && op.lastReadAt >= input.attendance.lastReadAt!) {
      return { stored: false };
    }
    writeAttendance(tx, ref, op, input.fleetId, input.attendance, now);
    return { stored: true };
  });
}

async function endOpAt(db: Firestore, opId: string, at: number, now: number): Promise<void> {
  const ref = opRef(db, opId);
  await db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    if (op.endedAt !== null) return;
    const closing = { endedAt: closeAt(at, op.startedAt, now) };
    const stamp = nextStamp(now, op.updatedAt);
    tx.update(ref, {
      ...closing,
      ...closeTimes({ ...op, ...closing }, op.lastReadAt, now),
      rosterIds: [],
      updatedAt: stamp,
      headerStamp: stamp,
    });
  });
  await clearList(db, ref, 'waitlist');
}

export const endFleetOpFromTracking = endOpAt;

async function tombstone(db: Firestore, opId: string, now: number): Promise<void> {
  const ref = opRef(db, opId);
  const until = now + FLEET_SERVER_KEEP_MS;
  await db.runTransaction(async (tx) => {
    const op = (await tx.get(ref)).data() as StoredFleetOp | undefined;
    if (!op || op.deletedAt !== null) return;
    const stamp = nextStamp(now, op.updatedAt);
    const next: StoredFleetOp = {
      ...op,
      name: '',
      formUp: '',
      briefing: '',
      fits: [],
      reimbursement: null,
      calendarEventId: null,
      fleetId: null,
      creatorName: '',
      bossName: '',
      attendeeIds: [],
      rosterIds: [],
      signUpCount: 0,
      waitingCount: 0,
      lastReadAt: null,
      visibleUntil: until,
      sweepAt: until,
      deletedAt: now,
      updatedAt: stamp,
      headerStamp: stamp,
    };
    tx.set(ref, next);
  });
  await clearList(db, ref, 'signup');
  await clearList(db, ref, 'waitlist');
  await clearClaims(db, ref);
  await attendanceRef(ref).delete();
}

export async function closeFleetOp(
  deps: FleetDeps,
  caller: Caller,
  input: { opId: string; change: FleetCloseChange; at: number }
): Promise<void> {
  const viewer = viewerOfCaller(caller);
  const ref = opRef(deps.db, input.opId);
  const before = (await ref.get()).data() as StoredFleetOp | undefined;
  if (!before) throw gone();
  if (before.deletedAt !== null) return;
  const member = await isAudienceMember(deps, viewer, before.audience);
  const creator = creatorRights(before, [caller], member);
  const boss =
    (input.change === 'end' || input.change === 'reopen') &&
    bossRights(before, [viewer.characterId]);
  if (!creator && !boss) throw denied();
  if (input.change === 'delete') {
    await tombstone(deps.db, input.opId, deps.now());
    return;
  }
  await deps.db.runTransaction(async (tx) => {
    const op = await liveOp(tx, ref);
    const reopening = input.change === 'reopen';
    if (reopening ? op.endedAt === null : op.endedAt !== null) return;
    const now = deps.now();
    const closing = reopening
      ? { endedAt: null, reopenedAt: now, fleetId: null }
      : { endedAt: closeAt(input.at, op.startedAt, now) };
    const stamp = nextStamp(now, op.updatedAt);
    tx.update(ref, {
      ...closing,
      ...closeTimes({ ...op, ...closing }, op.lastReadAt, now),
      rosterIds: [],
      updatedAt: stamp,
      headerStamp: stamp,
    });
  });
  await clearList(deps.db, ref, 'waitlist');
}

async function viewerKeys(deps: FleetDeps, viewers: readonly FleetViewer[]): Promise<Set<string>> {
  const keys = new Set<string>();
  const affiliations = await deps.affiliations(viewers.map((v) => v.characterId));
  for (const viewer of viewers) {
    const found = affiliations.get(viewer.characterId);
    if (found) keys.add(`corp:${found.corporationId}`);
    if (found?.allianceId) keys.add(`alliance:${found.allianceId}`);
    const index = await deps.db
      .collection('characters')
      .doc(viewer.uid)
      .collection(CHARACTER_COMMUNITIES_COLLECTION)
      .limit(MAX_COMMUNITIES_PER_CHARACTER)
      .get();
    for (const entry of index.docs) {
      if (await isCurrentMember(deps.db, entry.id, viewer)) keys.add(`community:${entry.id}`);
    }
  }
  return keys;
}

async function visibleOps(
  deps: FleetDeps,
  viewers: readonly FleetViewer[],
  keys: ReadonlySet<string>
): Promise<StoredFleetOp[]> {
  const collection = deps.db.collection(FLEET_OPS_COLLECTION);
  const now = deps.now();
  const queries = [
    ...[...keys].map((key) => collection.where('audienceKey', '==', key)),
    ...chunk(
      viewers.map((v) => v.uid),
      IN_QUERY_LIMIT
    ).map((uids) => collection.where('creatorUid', 'in', uids)),
    ...chunk(
      viewers.map((v) => v.characterId),
      IN_QUERY_LIMIT
    ).map((ids) => collection.where('watcherIds', 'array-contains-any', ids)),
  ];
  const found = new Map<string, StoredFleetOp>();
  const snapshots = await Promise.all(
    queries.map((query) =>
      query
        .where('visibleUntil', '>', now)
        .orderBy('visibleUntil', 'desc')
        .limit(FLEET_OP_LIMITS.listPerQuery)
        .get()
    )
  );
  for (const snapshot of snapshots) {
    for (const doc of snapshot.docs) found.set(doc.id, doc.data() as StoredFleetOp);
  }
  return [...found.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

async function loadView(
  deps: FleetDeps,
  op: StoredFleetOp,
  access: NonNullable<ReturnType<typeof accessFor>>,
  mine: ReadonlySet<number>,
  creator: boolean
): Promise<SharedOpView> {
  const ref = opRef(deps.db, op.id);
  const [signUps, waiting, attendance, claims] = await Promise.all([
    listCollection(ref, 'signup').get(),
    listCollection(ref, 'waitlist').get(),
    attendanceRef(ref).get(),
    claimsCollection(ref).get(),
  ]);
  return opView(
    op,
    signUps.docs.map((d) => d.data() as SharedEntry),
    waiting.docs.map((d) => d.data() as SharedEntry),
    (attendance.data() as SharedAttendance | undefined) ?? null,
    access,
    mine,
    claimsFor(
      claims.docs.map((d) => d.data() as LossClaim),
      creator,
      mine
    )
  );
}

export async function listFleetOps(
  deps: FleetDeps,
  viewers: readonly FleetViewer[],
  have: ReadonlyMap<string, number>
): Promise<FleetListResult> {
  const keys = await viewerKeys(deps, viewers);
  const affiliations = await deps.affiliations(viewers.map((v) => v.characterId));
  const mine = new Set(viewers.map((v) => v.characterId));
  const officerOf = new Map<string, Promise<boolean>>();
  const officer = (corporationId: string): Promise<boolean> => {
    let held = officerOf.get(corporationId);
    if (!held) {
      const inCorp = viewers.filter(
        (v) => String(affiliations.get(v.characterId)?.corporationId) === corporationId
      );
      held = Promise.all(inCorp.map((v) => deps.isOfficer(v, Number(corporationId)))).then((all) =>
        all.includes(true)
      );
      officerOf.set(corporationId, held);
    }
    return held;
  };
  const communityAdmin = new Map<string, Promise<boolean>>();
  const admin = (communityId: string): Promise<boolean> => {
    let held = communityAdmin.get(communityId);
    if (!held) {
      held = deps.db
        .collection('communities')
        .doc(communityId)
        .get()
        .then((snap) => viewers.some((v) => v.uid === snap.get('adminUid')));
      communityAdmin.set(communityId, held);
    }
    return held;
  };

  const result: FleetListResult = { ops: [], unchanged: [], deleted: [] };
  let size = 0;
  for (const op of await visibleOps(deps, viewers, keys)) {
    if (op.deletedAt !== null) {
      result.deleted.push(op.id);
      continue;
    }
    const member = keys.has(op.audienceKey);
    const { kind, id } = op.audience;
    const isOfficer =
      member && kind === 'corp'
        ? await officer(id!)
        : member && kind === 'community'
          ? await admin(id!)
          : false;
    const access = accessFor(op, {
      characterIds: [...mine],
      owners: viewers,
      member,
      officer: isOfficer,
    });
    if (access === null) continue;
    if (access !== 'guest' && have.get(op.id) === op.updatedAt) {
      result.unchanged.push(op.id);
      continue;
    }
    if (size > RESPONSE_BUDGET_CHARS) continue;
    const view = await loadView(deps, op, access, mine, creatorRights(op, viewers, member));
    size += JSON.stringify(view).length;
    result.ops.push(view);
  }
  return result;
}

export async function readLinkFleetOp(
  deps: FleetDeps,
  caller: Caller | null,
  opId: string
): Promise<SharedOpView> {
  const op = await readOp(deps, opId);
  if (op.audience.kind !== 'link' || op.visibleUntil <= deps.now()) throw gone();
  if (!caller) return linkView(op, [], []);
  const own = String(signedInCharacter(caller));
  const ref = opRef(deps.db, opId);
  const [signUp, waiting] = await Promise.all(
    (['signup', 'waitlist'] as const).map(async (list) => {
      const snap = await listCollection(ref, list).doc(own).get();
      return snap.exists ? [snap.data() as SharedEntry] : [];
    })
  );
  const claims = await claimsCollection(ref)
    .where('characterId', '==', signedInCharacter(caller))
    .get();
  return linkView(
    op,
    signUp,
    waiting,
    claims.docs.map((d) => d.data() as LossClaim)
  );
}

export async function purgeOwnFleetOps(
  db: Firestore,
  uid: string,
  now: number,
  ownerHash?: string
): Promise<number> {
  const mine = await db.collection(FLEET_OPS_COLLECTION).where('creatorUid', '==', uid).get();
  const own = mine.docs
    .map((doc) => doc.data() as StoredFleetOp)
    .filter((op) => op.deletedAt === null && !ownedByCorpOrCommunity(op.audience))
    .filter((op) => ownerHash === undefined || op.creatorOwnerHash === ownerHash);
  for (const op of own) await tombstone(db, op.id, now);
  return own.length;
}
