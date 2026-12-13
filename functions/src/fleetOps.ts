import { HttpsError } from 'firebase-functions/v2/https';
import { boundedString, docId, record } from './communities.js';
import type { LossClaim, ReimbursementTerms } from './fleetReimbursement.js';
import { parseTerms } from './fleetTerms.js';
import { intIn, oneOf } from './inputParse.js';
import { DAY_MS } from './timeConstants.js';

export const FLEET_OPS_COLLECTION = 'fleetOps';
export const FLEET_SIGNUPS_COLLECTION = 'signups';
export const FLEET_WAITLIST_COLLECTION = 'waitlist';
export const FLEET_ATTENDANCE_COLLECTION = 'attendance';
export const FLEET_ATTENDANCE_DOC = 'record';
export const FLEET_CLAIMS_COLLECTION = 'claims';
export const FLEET_CLAIM_THROTTLE_COLLECTION = 'claimThrottle';

export const FLEET_SERVER_KEEP_MS = 30 * DAY_MS;

export const FLEET_OP_LIMITS = {
  name: 120,
  audienceName: 100,
  formUp: 1000,
  briefing: 20_000,
  fits: 60,
  eft: 10_000,
  fitName: 120,
  pilotLimit: 256,
  missingSkills: 200,
  signUps: 1000,
  waiting: 500,
  attendancePilots: 1000,
  spans: 6000,
  gaps: 500,
  watchers: 3000,
  openOpsPerCreator: 100,
  listPerQuery: 200,
  knownOps: 500,
  tokens: 50,
} as const;

const MAX_TIME = 4_102_444_800_000;

export type SharedAudienceKind = 'community' | 'corp' | 'alliance' | 'link';
const AUDIENCE_KINDS = ['community', 'corp', 'alliance', 'link'] as const;
const OP_TYPES = ['combat', 'mining', 'hauling', 'other'] as const;
const ROLES = [
  'dps',
  'logistics',
  'boosts',
  'tackle',
  'scout',
  'miner',
  'hauler',
  'defence',
] as const;
export type SharedFleetRole = (typeof ROLES)[number];

export interface SharedAudience {
  kind: SharedAudienceKind;
  id: string | null;
  name: string;
}

export interface SharedFit {
  id: string;
  name: string;
  shipTypeId: number;
  role: SharedFleetRole;
  wanted: number | null;
  eft: string;
}

export interface SharedShip {
  role: SharedFleetRole;
  shipTypeId: number;
  fitId: string | null;
  eft: string | null;
  skills: {
    missing: { skillTypeId: number; level: number }[];
    canFlyFitIds: string[];
  } | null;
  answer?: 'coming' | 'maybe';
}

export interface SharedEntry extends SharedShip {
  characterId: number;
  name: string;
  at: number;
}

export interface SharedSpan {
  from: number;
  to: number;
  shipTypeId: number;
  systemId: number;
}

export interface SharedAttendance {
  pilots: { characterId: number; spans: SharedSpan[] }[];
  lastReadAt: number | null;
  gaps: { from: number; to: number }[];
}

export interface FleetOpHeader {
  name: string;
  type: (typeof OP_TYPES)[number];
  audience: SharedAudience;
  startsAt: number;
  formUp: string;
  briefing: string;
  calendarEventId: number | null;
  fits: SharedFit[];
  takesSignUps: boolean;
  hasWaitlist: boolean;
  pilotLimit: number;
  bossId: number;
  fleetId: number | null;
  startedAt: number | null;
  endedAt: number | null;
  cancelledAt: number | null;
  reimbursement?: ReimbursementTerms | null;
}

export interface StoredFleetOp extends FleetOpHeader {
  id: string;
  creatorUid: string;
  creatorOwnerHash: string;
  creatorId: number;
  creatorName: string;
  bossName: string;
  audienceKey: string;
  watcherIds: number[];
  attendeeIds: number[];
  rosterIds: number[];
  signUpCount: number;
  waitingCount: number;
  lastReadAt: number | null;
  visibleUntil: number;
  sweepAt: number | null;
  deletedAt: number | null;
  updatedAt: number;
  headerStamp: number;
}

export interface SharedOpView extends FleetOpHeader {
  id: string;
  creatorId: number;
  creatorName: string;
  bossName: string;
  updatedAt: number;
  signUps: SharedEntry[];
  waiting: SharedEntry[];
  attendance: SharedAttendance | null;
  attendanceFull: boolean;
  claims: LossClaim[];
}

export type FleetList = 'signup' | 'waitlist';
export type FleetCloseChange = 'end' | 'reopen' | 'cancel' | 'delete';
export type FleetAccess = 'full' | 'audience' | 'guest';

const invalid = (message: string) => new HttpsError('invalid-argument', message);

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.length > max) {
    throw invalid(`${field} must be at most ${max} characters`);
  }
  return value;
}

function flag(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw invalid(`${field} must be true or false`);
  return value;
}

function list<T>(value: unknown, field: string, max: number, item: (raw: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > max) {
    throw invalid(`${field} must be a list of at most ${max}`);
  }
  return value.map(item);
}

function orNull<T>(value: unknown, parse: (present: unknown) => T): T | null {
  return value === null || value === undefined ? null : parse(value);
}

const positive = (value: unknown, field: string) => intIn(value, field, 1, Number.MAX_SAFE_INTEGER);
const time = (value: unknown, field: string) => intIn(value, field, 0, MAX_TIME);

export function parseOpId(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw invalid('opId must be a UUID');
  }
  return value;
}

function parseAudience(value: unknown): SharedAudience {
  const d = record(value);
  const kind = oneOf(d.kind, 'audience.kind', AUDIENCE_KINDS);
  const name = text(d.name, 'audience.name', FLEET_OP_LIMITS.audienceName);
  if (kind === 'link') return { kind, id: null, name };
  if (kind === 'community') return { kind, id: docId(d.id, 'audience.id'), name };
  if (typeof d.id !== 'string' || !/^\d{1,15}$/.test(d.id)) {
    throw invalid('audience.id must be a number');
  }
  return { kind, id: d.id, name };
}

export function audienceKeyOf(audience: SharedAudience): string {
  return audience.kind === 'link' ? 'link' : `${audience.kind}:${audience.id}`;
}

function parseFit(value: unknown): SharedFit {
  const d = record(value);
  return {
    id: boundedString(d.id, 'fit.id', 128),
    name: text(d.name, 'fit.name', FLEET_OP_LIMITS.fitName),
    shipTypeId: positive(d.shipTypeId, 'fit.shipTypeId'),
    role: oneOf(d.role, 'fit.role', ROLES),
    wanted: orNull(d.wanted, (v) => intIn(v, 'fit.wanted', 0, FLEET_OP_LIMITS.pilotLimit)),
    eft: text(d.eft, 'fit.eft', FLEET_OP_LIMITS.eft),
  };
}

function parseHeader(value: unknown): FleetOpHeader {
  const d = record(value);
  const audience = parseAudience(d.audience);
  const reimburses = audience.kind === 'community' || audience.kind === 'link';
  return {
    reimbursement: reimburses ? orNull(d.reimbursement, parseTerms) : null,
    name: boundedString(d.name, 'name', FLEET_OP_LIMITS.name),
    type: oneOf(d.type, 'type', OP_TYPES),
    audience,
    startsAt: time(d.startsAt, 'startsAt'),
    formUp: text(d.formUp, 'formUp', FLEET_OP_LIMITS.formUp),
    briefing: text(d.briefing, 'briefing', FLEET_OP_LIMITS.briefing),
    calendarEventId: orNull(d.calendarEventId, (v) => positive(v, 'calendarEventId')),
    fits: list(d.fits, 'fits', FLEET_OP_LIMITS.fits, parseFit),
    takesSignUps: flag(d.takesSignUps, 'takesSignUps'),
    hasWaitlist: flag(d.hasWaitlist, 'hasWaitlist'),
    pilotLimit: intIn(d.pilotLimit, 'pilotLimit', 1, FLEET_OP_LIMITS.pilotLimit),
    bossId: positive(d.bossId, 'bossId'),
    fleetId: orNull(d.fleetId, (v) => positive(v, 'fleetId')),
    startedAt: orNull(d.startedAt, (v) => time(v, 'startedAt')),
    endedAt: orNull(d.endedAt, (v) => time(v, 'endedAt')),
    cancelledAt: orNull(d.cancelledAt, (v) => time(v, 'cancelledAt')),
  };
}

export function parsePublishInput(data: unknown) {
  const d = record(data);
  return {
    opId: parseOpId(d.opId),
    create: flag(d.create, 'create'),
    header: parseHeader(d.header),
  };
}

function parseSkills(value: unknown): SharedShip['skills'] {
  const d = record(value);
  return {
    missing: list(d.missing, 'skills.missing', FLEET_OP_LIMITS.missingSkills, (raw) => {
      const row = record(raw);
      return {
        skillTypeId: positive(row.skillTypeId, 'skillTypeId'),
        level: intIn(row.level, 'level', 1, 5),
      };
    }),
    canFlyFitIds: list(d.canFlyFitIds, 'skills.canFlyFitIds', FLEET_OP_LIMITS.fits, (raw) =>
      boundedString(raw, 'fitId', 128)
    ),
  };
}

const parseList = (value: unknown): FleetList =>
  oneOf(value, 'list', ['signup', 'waitlist'] as const);

function parseShip(value: unknown, which: FleetList): SharedShip {
  const d = record(value);
  return {
    role: oneOf(d.role, 'role', ROLES),
    shipTypeId: positive(d.shipTypeId, 'shipTypeId'),
    fitId: orNull(d.fitId, (v) => boundedString(v, 'fitId', 128)),
    eft: orNull(d.eft, (v) => text(v, 'eft', FLEET_OP_LIMITS.eft)),
    skills: orNull(d.skills, parseSkills),
    ...(which === 'signup'
      ? { answer: oneOf(d.answer, 'answer', ['coming', 'maybe'] as const) }
      : {}),
  };
}

export function parseSetEntryInput(data: unknown) {
  const d = record(data);
  const which = parseList(d.list);
  return {
    opId: parseOpId(d.opId),
    list: which,
    entry: orNull(d.entry, (v) => parseShip(v, which)),
  };
}

export type ManageChange =
  { kind: 'remove' } | { kind: 'role'; role: SharedFleetRole } | { kind: 'at'; at: number };

function parseManageChange(value: unknown): ManageChange {
  const d = record(value);
  const kind = oneOf(d.kind, 'change.kind', ['remove', 'role', 'at'] as const);
  if (kind === 'remove') return { kind };
  if (kind === 'role') return { kind, role: oneOf(d.role, 'change.role', ROLES) };
  return { kind, at: intIn(d.at, 'change.at', -MAX_TIME, MAX_TIME) };
}

export function parseManageEntryInput(data: unknown) {
  const d = record(data);
  return {
    opId: parseOpId(d.opId),
    list: parseList(d.list),
    characterId: positive(d.characterId, 'characterId'),
    change: parseManageChange(d.change),
  };
}

export function parseCloseInput(data: unknown) {
  const d = record(data);
  return {
    opId: parseOpId(d.opId),
    change: oneOf(d.change, 'change', ['end', 'reopen', 'cancel', 'delete'] as const),
    at: time(d.at, 'at'),
  };
}

function parseAttendance(value: unknown): SharedAttendance {
  const d = record(value);
  let spans = 0;
  const seen = new Set<number>();
  const pilots = list(d.pilots, 'pilots', FLEET_OP_LIMITS.attendancePilots, (raw) => {
    const row = record(raw);
    const characterId = positive(row.characterId, 'characterId');
    if (seen.has(characterId)) throw invalid('A pilot is listed twice');
    seen.add(characterId);
    const own = list(row.spans, 'spans', FLEET_OP_LIMITS.spans, (s) => {
      const span = record(s);
      return {
        from: time(span.from, 'from'),
        to: time(span.to, 'to'),
        shipTypeId: positive(span.shipTypeId, 'shipTypeId'),
        systemId: positive(span.systemId, 'systemId'),
      };
    });
    spans += own.length;
    if (spans > FLEET_OP_LIMITS.spans) throw invalid('Too many attendance spans');
    return { characterId, spans: own };
  });
  return {
    pilots,
    lastReadAt: time(d.lastReadAt, 'lastReadAt'),
    gaps: list(d.gaps, 'gaps', FLEET_OP_LIMITS.gaps, (raw) => {
      const gap = record(raw);
      return { from: time(gap.from, 'from'), to: time(gap.to, 'to') };
    }),
  };
}

export function parseAttendanceUpload(data: unknown) {
  const d = record(data);
  return {
    opId: parseOpId(d.opId),
    fleetId: orNull(d.fleetId, (v) => positive(v, 'fleetId')),
    attendance: parseAttendance(d.attendance),
  };
}

export function parseListInput(data: unknown) {
  const d = record(data);
  const have = record(d.have);
  const ids = Object.keys(have);
  if (ids.length > FLEET_OP_LIMITS.knownOps) throw invalid('Too many known ops');
  return {
    accessTokens: list(d.accessTokens, 'accessTokens', FLEET_OP_LIMITS.tokens, (v) =>
      boundedString(v, 'accessToken', 8192)
    ),
    have: new Map(ids.map((id) => [parseOpId(id), time(have[id], 'updatedAt')])),
  };
}

export function parseReadInput(data: unknown): { opId: string } {
  return { opId: parseOpId(record(data).opId) };
}

export interface Owner {
  uid: string;
  ownerHash: string;
}

export interface ViewerFacts {
  characterIds: readonly number[];
  owners: readonly Owner[];
  member: boolean;
  officer: boolean;
}

export const ownedByCorpOrCommunity = (audience: SharedAudience): boolean =>
  audience.kind === 'corp' || audience.kind === 'community';

export function creatorRights(
  op: Pick<StoredFleetOp, 'creatorUid' | 'creatorOwnerHash' | 'audience'>,
  owners: readonly Owner[],
  member: boolean
): boolean {
  const created = owners.some(
    (o) => o.uid === op.creatorUid && o.ownerHash === op.creatorOwnerHash
  );
  return created && (member || !ownedByCorpOrCommunity(op.audience));
}

export function bossRights(
  op: Pick<StoredFleetOp, 'bossId' | 'creatorId'>,
  characterIds: readonly number[]
): boolean {
  return op.bossId !== op.creatorId && characterIds.includes(op.bossId);
}

export function accessFor(op: StoredFleetOp, viewer: ViewerFacts): FleetAccess | null {
  if (op.deletedAt !== null) return null;
  const mine = new Set(viewer.characterIds);
  if (
    viewer.officer ||
    creatorRights(op, viewer.owners, viewer.member) ||
    bossRights(op, viewer.characterIds)
  ) {
    return 'full';
  }
  if (viewer.member) return 'audience';
  const seen = (ids: readonly number[]) => ids.some((id) => mine.has(id));
  if (seen(op.rosterIds) || seen(op.attendeeIds)) return 'guest';
  return op.audience.kind === 'link' && seen(op.watcherIds) ? 'guest' : null;
}

export function entryForViewer<T extends SharedEntry>(
  entry: T,
  access: FleetAccess,
  mine: ReadonlySet<number>
): T {
  return access === 'full' || mine.has(entry.characterId) ? entry : { ...entry, skills: null };
}

export function inFleetNow(attendance: SharedAttendance): number[] {
  return attendance.pilots
    .filter((p) => p.spans.at(-1)?.to === attendance.lastReadAt)
    .map((p) => p.characterId);
}

export function opAttendanceFor(
  op: Pick<StoredFleetOp, 'startedAt' | 'endedAt' | 'cancelledAt' | 'rosterIds'>,
  attendance: SharedAttendance,
  access: FleetAccess,
  mine: ReadonlySet<number>
): SharedAttendance {
  if (access === 'full') return attendance;
  const live = op.startedAt !== null && op.endedAt === null && op.cancelledAt === null;
  const inFleet = live && op.rosterIds.some((id) => mine.has(id));
  const roster = new Set(inFleet ? inFleetNow(attendance) : []);
  return {
    pilots: attendance.pilots.flatMap((p) => {
      if (mine.has(p.characterId)) return [p];
      return roster.has(p.characterId) ? [{ ...p, spans: p.spans.slice(-1) }] : [];
    }),
    lastReadAt: attendance.lastReadAt,
    gaps: [],
  };
}

const onRoster = (op: Pick<StoredFleetOp, 'rosterIds'>, mine: ReadonlySet<number>) =>
  op.rosterIds.some((id) => mine.has(id));

export function opView(
  op: StoredFleetOp,
  signUps: readonly SharedEntry[],
  waiting: readonly SharedEntry[],
  attendance: SharedAttendance | null,
  access: FleetAccess,
  mine: ReadonlySet<number>,
  claims: readonly LossClaim[] = []
): SharedOpView {
  const entries = (rows: readonly SharedEntry[]) =>
    rows
      .filter((row) => access !== 'guest' || mine.has(row.characterId))
      .map((row) => entryForViewer(row, access, mine));
  const hidden = access === 'guest';
  return {
    id: op.id,
    creatorId: op.creatorId,
    creatorName: op.creatorName,
    name: op.name,
    type: op.type,
    audience: op.audience,
    startsAt: op.startsAt,
    formUp: op.formUp,
    briefing: op.briefing,
    calendarEventId: hidden ? null : op.calendarEventId,
    fits: op.fits,
    takesSignUps: op.takesSignUps,
    hasWaitlist: op.hasWaitlist,
    pilotLimit: op.pilotLimit,
    bossId: hidden ? op.creatorId : op.bossId,
    bossName: hidden ? op.creatorName : op.bossName,
    fleetId: access === 'full' ? op.fleetId : null,
    startedAt: op.startedAt,
    endedAt: op.endedAt,
    cancelledAt: op.cancelledAt,
    updatedAt: hidden && !onRoster(op, mine) ? op.headerStamp : op.updatedAt,
    signUps: entries(signUps),
    waiting: entries(waiting),
    attendance: attendance && opAttendanceFor(op, attendance, access, mine),
    attendanceFull: access === 'full',
    reimbursement: op.reimbursement ?? null,
    claims: [...claims],
  };
}

export function linkView(
  op: StoredFleetOp,
  ownSignUps: readonly SharedEntry[],
  ownWaiting: readonly SharedEntry[],
  ownClaims: readonly LossClaim[] = []
): SharedOpView {
  const mine = new Set([...ownSignUps, ...ownWaiting].map((row) => row.characterId));
  return {
    ...opView(op, ownSignUps, ownWaiting, null, 'guest', mine, ownClaims),
    updatedAt: op.headerStamp,
  };
}

export function closeTimes(
  header: Pick<FleetOpHeader, 'endedAt' | 'cancelledAt'>,
  lastReadAt: number | null,
  now: number
): { visibleUntil: number; sweepAt: number | null } {
  const closed = header.cancelledAt ?? header.endedAt;
  if (closed === null) {
    return {
      visibleUntil: Number.MAX_SAFE_INTEGER,
      sweepAt: lastReadAt === null ? null : Math.min(lastReadAt, now) + FLEET_SERVER_KEEP_MS,
    };
  }
  const until = Math.min(closed, now) + FLEET_SERVER_KEEP_MS;
  return { visibleUntil: until, sweepAt: until };
}
