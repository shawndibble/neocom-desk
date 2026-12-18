import type { LossClaim, ReimbursementTerms } from './fleetReimbursement.js';
import { DAY_MS, MINUTE_MS } from './timeConstants.js';

export const FLEET_CAP = 256;
export const MAX_READ_GAP_MS = 3 * MINUTE_MS;
export const FLEET_UNREAD_END_MS = DAY_MS;

export const FLEET_OP_LIMITS = {
  name: 120,
  audienceName: 100,
  formUp: 1000,
  briefing: 20_000,
  fits: 60,
  eft: 10_000,
  fitName: 120,
  pilotLimit: FLEET_CAP,
  missingSkills: 200,
  signUps: 1000,
  waiting: 500,
  attendancePilots: 1000,
  spans: 12_000,
  gaps: 500,
  watchers: 3000,
  openOpsPerCreator: 100,
  listPerQuery: 200,
  knownOps: 500,
  tokens: 50,
} as const;

export type FleetOpType = 'combat' | 'mining' | 'hauling' | 'other';

export const FLEET_ROLES = {
  combat: ['dps', 'logistics', 'boosts', 'tackle', 'scout'],
  mining: ['miner', 'boosts', 'hauler', 'defence'],
  hauling: ['hauler', 'scout', 'defence'],
  other: ['dps', 'logistics', 'boosts', 'tackle', 'scout', 'miner', 'hauler', 'defence'],
} as const satisfies Record<FleetOpType, readonly string[]>;

export type FleetRole = (typeof FLEET_ROLES)[FleetOpType][number];

export type SharedAudienceKind = 'community' | 'corp' | 'alliance' | 'link';
export type FleetAudienceKind = 'private' | SharedAudienceKind;

export interface FleetAudience<Kind extends FleetAudienceKind = FleetAudienceKind> {
  kind: Kind;
  id: string | null;
  name: string;
}

export const reimbursesAudience = (audience: { kind: FleetAudienceKind }): boolean =>
  audience.kind === 'community' || audience.kind === 'link';

export const ownedByCorpOrCommunity = (audience: { kind: FleetAudienceKind }): boolean =>
  audience.kind === 'corp' || audience.kind === 'community';

export interface FleetFit {
  id: string;
  name: string;
  shipTypeId: number;
  role: FleetRole;
  wanted: number | null;
  eft: string;
}

export interface FleetSkillReport {
  missing: { skillTypeId: number; level: number }[];
  canFlyFitIds: string[];
}

export interface FleetPilotShip {
  characterId: number;
  name: string;
  role: FleetRole;
  shipTypeId: number;
  fitId: string | null;
  eft: string | null;
  skills: FleetSkillReport | null;
  at: number;
}

export interface FleetSignUp extends FleetPilotShip {
  answer: 'coming' | 'maybe';
}

export type FleetWaiter = FleetPilotShip;

export interface AttendanceSpan {
  from: number;
  to: number;
  shipTypeId: number;
  systemId: number;
}

export interface AttendancePilot {
  characterId: number;
  spans: AttendanceSpan[];
}

export interface TimeWindow {
  from: number;
  to: number;
}

export interface Attendance {
  pilots: AttendancePilot[];
  lastReadAt: number | null;
  gaps: TimeWindow[];
}

export interface FleetOpHeader<Kind extends FleetAudienceKind = SharedAudienceKind> {
  name: string;
  type: FleetOpType;
  audience: FleetAudience<Kind>;
  startsAt: number;
  formUp: string;
  briefing: string;
  calendarEventId: number | null;
  fits: FleetFit[];
  takesSignUps: boolean;
  hasWaitlist: boolean;
  pilotLimit: number;
  bossId: number;
  fleetId: number | null;
  startedAt: number | null;
  endedAt: number | null;
  reimbursement?: ReimbursementTerms | null;
}

export interface FleetOpView<
  Kind extends FleetAudienceKind = SharedAudienceKind,
  Entry extends FleetPilotShip = FleetPilotShip,
  Waiter extends FleetPilotShip = Entry,
> extends FleetOpHeader<Kind> {
  id: string;
  creatorId: number;
  creatorName: string;
  bossName: string;
  updatedAt: number;
  headerStamp: number;
  guest?: boolean;
  reopenedAt?: number;
  signUps: Entry[];
  waiting: Waiter[];
  attendance: Attendance | null;
  attendanceFull: boolean;
  claims?: LossClaim[];
}

export function inFleetNow(attendance: Attendance): number[] {
  return attendance.pilots
    .filter((p) => p.spans.at(-1)?.to === attendance.lastReadAt)
    .map((p) => p.characterId);
}

export interface FleetClock {
  startedAt: number | null;
  endedAt: number | null;
  reopenedAt?: number | null;
}

export function endedAtOf(op: FleetClock, lastReadAt: number | null, now: number): number | null {
  if (op.endedAt !== null) return op.endedAt;
  if (op.startedAt === null) return null;
  const lastSeen = Math.max(op.startedAt, lastReadAt ?? 0);
  return now - Math.max(lastSeen, op.reopenedAt ?? 0) > FLEET_UNREAD_END_MS ? lastSeen : null;
}

export function gapsUntil(
  startedAt: number,
  attendance: Pick<Attendance, 'lastReadAt' | 'gaps'> | null,
  until: number
): TimeWindow[] {
  const lastSeen = attendance?.lastReadAt ?? startedAt;
  const open = until - lastSeen > MAX_READ_GAP_MS ? [{ from: lastSeen, to: until }] : [];
  return [...(attendance?.gaps ?? []), ...open];
}

export interface TrackedTimes extends FleetClock {
  attendance: Pick<Attendance, 'lastReadAt' | 'gaps'> | null;
}

export function trackingGapsOf(op: TrackedTimes, now: number): TimeWindow[] {
  if (op.startedAt === null) return [];
  const until = endedAtOf(op, op.attendance?.lastReadAt ?? null, now) ?? now;
  return gapsUntil(op.startedAt, op.attendance, until);
}

export const inTrackingGap = (op: TrackedTimes, at: number, now: number): boolean =>
  trackingGapsOf(op, now).some((gap) => at >= gap.from && at <= gap.to);

export interface FleetReading {
  characterId: number;
  shipTypeId: number;
  systemId: number;
  joinedAt: number;
}

export const EMPTY_ATTENDANCE: Attendance = { pilots: [], lastReadAt: null, gaps: [] };

export function applyReading(
  attendance: Attendance,
  members: readonly FleetReading[],
  readAt: number,
  startedAt: number
): Attendance {
  const previous = attendance.lastReadAt;
  const since = previous ?? startedAt;
  const gapped = readAt - since > MAX_READ_GAP_MS;
  const floor = gapped ? readAt : since;
  const pilots = new Map(attendance.pilots.map((p) => [p.characterId, p.spans]));

  for (const member of members) {
    const spans = [...(pilots.get(member.characterId) ?? [])];
    const last = spans.at(-1);
    const stayed = !gapped && previous !== null && last?.to === previous;
    const { shipTypeId, systemId } = member;
    if (stayed && last.shipTypeId === shipTypeId) {
      spans[spans.length - 1] = { ...last, to: readAt, systemId };
    } else {
      const from = stayed ? previous : Math.min(readAt, Math.max(member.joinedAt, floor));
      spans.push({ from, to: readAt, shipTypeId, systemId });
    }
    pilots.set(member.characterId, spans);
  }

  return {
    pilots: [...pilots].map(([characterId, spans]) => ({ characterId, spans })),
    lastReadAt: readAt,
    gaps: gapped ? [...attendance.gaps, { from: since, to: readAt }] : attendance.gaps,
  };
}
