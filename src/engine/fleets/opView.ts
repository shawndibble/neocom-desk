import { MINUTE_MS } from '../../lib/age';
import { formatDuration } from '../../lib/duration';
import type { Translate } from '../../lib/translate';
import { inFleetNow, MAX_READ_GAP_MS, pilotMs, type AttendanceSpan } from './attendance';
import { opState, opSummary, signUpQueue } from './ops';
import type { FleetOp, FleetRole, FleetWaiter } from './types';

export type TrackingView =
  | 'running'
  | 'paused'
  | 'fleet-gone'
  | 'boss-changed'
  | 'not-boss'
  | 'unreachable'
  | 'no-access'
  | 'stopped'
  | 'off'
  | 'by-other'
  | 'live';

const SHARED_READ_GAP_MS = MAX_READ_GAP_MS + 2 * MINUTE_MS;

export function trackingView(op: FleetOp, now: number, boss = true): TrackingView {
  if (!boss) {
    const { lastReadAt } = op.attendance;
    return lastReadAt !== null && now - lastReadAt <= SHARED_READ_GAP_MS ? 'by-other' : 'live';
  }
  if (op.trackStatus === 'off' && op.attendance.lastReadAt !== null) return 'stopped';
  if (op.trackStatus === 'not-boss') return op.fleetId === null ? 'not-boss' : 'boss-changed';
  if (op.trackStatus !== 'tracking') return op.trackStatus;
  const lastAt = op.attendance.lastReadAt ?? op.startedAt ?? now;
  return now - lastAt > MAX_READ_GAP_MS ? 'paused' : 'running';
}

export interface TimeWindow {
  from: number;
  to: number;
}

export function attendanceWindow(op: FleetOp, now: number): TimeWindow {
  const from = op.startedAt ?? now;
  const lastRead = op.attendance.lastReadAt ?? from;
  const stalled = opState(op) === 'live' && now - lastRead > MAX_READ_GAP_MS;
  return { from, to: op.endedAt ?? (stalled ? now : lastRead) };
}

export function trackingGaps(op: FleetOp, window: TimeWindow): TimeWindow[] {
  const lastRead = op.attendance.lastReadAt ?? window.from;
  const open = window.to - lastRead > MAX_READ_GAP_MS ? [{ from: lastRead, to: window.to }] : [];
  return [...op.attendance.gaps, ...open];
}

export interface TimelineSegment {
  kind: 'fleet' | 'gap';
  from: number;
  width: number;
}

export function timelineSegments(
  spans: readonly TimeWindow[],
  gaps: readonly TimeWindow[],
  window: TimeWindow
): TimelineSegment[] {
  const length = window.to - window.from;
  if (length <= 0) return [];
  const clip = (kind: TimelineSegment['kind'], rows: readonly TimeWindow[]) =>
    rows.flatMap((row) => {
      const from = Math.max(window.from, row.from);
      const to = Math.min(window.to, row.to);
      return to > from
        ? [
            {
              kind,
              from: ((from - window.from) / length) * 100,
              width: ((to - from) / length) * 100,
            },
          ]
        : [];
    });
  return [...clip('fleet', spans), ...clip('gap', gaps)].sort((a, b) => a.from - b.from);
}

export interface AttendanceRow {
  characterId: number;
  spans: AttendanceSpan[];
  ms: number;
  shipTypeId: number;
  systemId: number;
  firstSeenAt: number;
  walkIn: boolean;
  inFleet: boolean;
  leftAt: number | null;
}

export function attendanceRows(op: FleetOp): AttendanceRow[] {
  const signed = new Set(op.signUps.map((s) => s.characterId));
  const present = new Set(inFleetNow(op.attendance));
  return op.attendance.pilots.map((pilot) => {
    const last = pilot.spans.at(-1)!;
    return {
      characterId: pilot.characterId,
      spans: pilot.spans,
      ms: pilotMs(pilot),
      shipTypeId: last.shipTypeId,
      systemId: last.systemId,
      firstSeenAt: pilot.spans[0]!.from,
      walkIn: !signed.has(pilot.characterId),
      inFleet: present.has(pilot.characterId),
      leftAt: present.has(pilot.characterId) ? null : last.to,
    };
  });
}

export const ROSTER_OUTCOMES = ['attended', 'walk-in', 'no-show', 'not-invited', 'maybe'] as const;

export type RosterOutcome = (typeof ROSTER_OUTCOMES)[number];

export interface RosterRow {
  characterId: number;
  name: string | null;
  outcome: RosterOutcome;
  entry: FleetWaiter | null;
  signedShipTypeId: number | null;
  flown: AttendanceRow | null;
}

export function opRoster(op: FleetOp): RosterRow[] {
  const signed = new Map(op.signUps.map((s) => [s.characterId, s]));
  const waiting = new Map(op.waiting.map((w) => [w.characterId, w]));
  const seen = new Map(attendanceRows(op).map((row) => [row.characterId, row]));
  const { overIds } = signUpQueue(op);
  const queued = (id: number) => waiting.has(id) || (op.hasWaitlist && overIds.has(id));

  return [...new Set([...signed.keys(), ...waiting.keys(), ...seen.keys()])].map((characterId) => {
    const signUp = signed.get(characterId);
    const entry = signUp ?? waiting.get(characterId) ?? null;
    const flown = seen.get(characterId) ?? null;
    let outcome: RosterOutcome;
    if (flown) outcome = signUp || !op.takesSignUps ? 'attended' : 'walk-in';
    else if (queued(characterId)) outcome = 'not-invited';
    else outcome = signUp?.answer === 'maybe' ? 'maybe' : 'no-show';
    return {
      characterId,
      name: entry?.name ?? null,
      outcome,
      entry,
      signedShipTypeId: signUp?.shipTypeId ?? null,
      flown,
    };
  });
}

interface Crewed {
  shipTypeId: number;
  role: FleetRole;
}

function crew(op: FleetOp): Crewed[] {
  const state = opState(op);
  if (state === 'planned' || state === 'cancelled') {
    return op.signUps.filter((s) => s.answer === 'coming');
  }
  const roleByHull = new Map<number, FleetRole>();
  for (const fit of op.fits) {
    if (!roleByHull.has(fit.shipTypeId)) roleByHull.set(fit.shipTypeId, fit.role);
  }
  return attendanceRows(op)
    .filter((row) => state === 'done' || row.inFleet)
    .flatMap((row) => {
      const role = roleByHull.get(row.shipTypeId);
      return role === undefined ? [] : [{ shipTypeId: row.shipTypeId, role }];
    });
}

export interface Coverage {
  have: number;
  wanted: number | null;
}

const addWanted = (a: number | null, b: number | null) =>
  a === null && b === null ? null : (a ?? 0) + (b ?? 0);

export function roleRows(op: FleetOp): (Coverage & { role: FleetRole })[] {
  const wanted = new Map<FleetRole, number | null>();
  for (const fit of op.fits) {
    wanted.set(fit.role, addWanted(wanted.get(fit.role) ?? null, fit.wanted));
  }
  const crewed = crew(op);
  return [...wanted].map(([role, count]) => ({
    role,
    have: crewed.filter((c) => c.role === role).length,
    wanted: count,
  }));
}

export function hullRows(op: FleetOp): (Coverage & { shipTypeId: number; role: FleetRole })[] {
  const hulls = new Map<number, { role: FleetRole; wanted: number | null }>();
  for (const fit of op.fits) {
    const hull = hulls.get(fit.shipTypeId);
    hulls.set(fit.shipTypeId, {
      role: hull?.role ?? fit.role,
      wanted: addWanted(hull?.wanted ?? null, fit.wanted),
    });
  }
  const crewed = crew(op);
  return [...hulls].map(([shipTypeId, { role, wanted }]) => ({
    shipTypeId,
    role,
    have: crewed.filter((c) => c.shipTypeId === shipTypeId).length,
    wanted,
  }));
}

export const fleetLength = (ms: number) => formatDuration(Math.floor(ms / MINUTE_MS) * 60);

export function reportText(
  op: FleetOp,
  {
    t,
    pilotName,
    shipName,
    date,
  }: {
    t: Translate;
    pilotName: (characterId: number) => string;
    shipName: (typeId: number) => string;
    date: string;
  }
): string {
  const summary = opSummary(op);
  const roster = opRoster(op).sort((a, b) => (b.flown?.ms ?? -1) - (a.flown?.ms ?? -1));
  const count = (outcome: RosterOutcome) => roster.filter((row) => row.outcome === outcome).length;
  return [
    op.name,
    date,
    t('fleets.summary.report.pilots', { count: summary.pilots }),
    t('fleets.summary.report.turnedOut', {
      seen: summary.turnedOut,
      signed: summary.signedUp,
    }),
    t('fleets.summary.report.walkIns', { count: summary.walkIns.length }),
    t('fleets.summary.report.noShows', { count: count('no-show') }),
    t('fleets.summary.report.notInvited', { count: count('not-invited') }),
    t('fleets.summary.report.length', { length: fleetLength(summary.lengthMs) }),
    '',
    ...roster.map(({ characterId, outcome, flown }) =>
      flown
        ? t(`fleets.summary.report.${outcome === 'walk-in' ? 'walkInLine' : 'line'}`, {
            pilot: pilotName(characterId),
            ship: shipName(flown.shipTypeId),
            time: fleetLength(flown.ms),
          })
        : t('fleets.summary.report.outcomeLine', {
            pilot: pilotName(characterId),
            outcome: t(`fleets.roster.outcomes.${outcome}`),
          })
    ),
  ].join('\n');
}
