import {
  applyReading,
  EMPTY_ATTENDANCE,
  type Attendance,
  type FleetReading,
} from './fleetModel.js';
import { HOUR_MS } from './timeConstants.js';

export const FLEET_TRACK_MAX_MS = 12 * HOUR_MS;
export const FLEET_TRACK_BUDGET_MS = 45_000;
export const FLEET_GONE_READS = 3;
export const FLEET_TRACKING_COLLECTION = 'fleetTracking';

export interface TrackingRecord {
  opId: string;
  characterId: number;
  startedAt: number;
  expiresAt: number;
  goneReads: number;
}

export interface TrackedOp {
  bossId: number;
  startedAt: number | null;
  endedAt: number | null;
  fleetId: number | null;
  deleted: boolean;
}

export type FleetReadOutcome =
  | { kind: 'members'; fleetId: number; members: FleetReading[] }
  | { kind: 'fleet-gone' | 'not-boss' | 'no-access' | 'unreachable' };

export type TrackingStopReason =
  | 'expired'
  | 'op-ended'
  | 'boss-changed'
  | 'grant-lost'
  | 'not-boss'
  | 'no-access'
  | 'fleet-gone'
  | 'user'
  | 'op-closed';

export type TrackingToken =
  { kind: 'ok'; accessToken: string } | { kind: 'lost' } | { kind: 'retry' };

export interface FleetTrackingDeps {
  now: () => number;
  list: () => Promise<TrackingRecord[]>;
  readOp: (opId: string) => Promise<TrackedOp | null>;
  accessToken: (characterId: number) => Promise<TrackingToken>;
  readFleet: (
    characterId: number,
    accessToken: string,
    trackedFleetId: number | null
  ) => Promise<FleetReadOutcome>;
  readAttendance: (opId: string) => Promise<Attendance | null>;
  store: (opId: string, fleetId: number, attendance: Attendance) => Promise<void>;
  endOp: (opId: string, at: number) => Promise<void>;
  setGoneReads: (opId: string, goneReads: number) => Promise<void>;
  stop: (opId: string, reason: TrackingStopReason) => Promise<void>;
  log: (message: string, data?: Record<string, unknown>) => void;
}

export interface FleetTrackingSummary {
  read: number;
  stopped: number;
}

export async function runFleetTracking(deps: FleetTrackingDeps): Promise<FleetTrackingSummary> {
  const summary: FleetTrackingSummary = { read: 0, stopped: 0 };
  const stop = async (opId: string, reason: TrackingStopReason) => {
    summary.stopped += 1;
    await deps.stop(opId, reason);
  };
  const startedAt = deps.now();
  const cached = new Map<number, ReturnType<FleetTrackingDeps['accessToken']>>();
  const shared: FleetTrackingDeps = {
    ...deps,
    accessToken: (characterId) => {
      const known = cached.get(characterId);
      if (known) return known;
      const fresh = deps.accessToken(characterId);
      cached.set(characterId, fresh);
      return fresh;
    },
  };
  for (const record of await deps.list()) {
    if (deps.now() - startedAt > FLEET_TRACK_BUDGET_MS) {
      deps.log('Fleet tracking ran out of time', { opId: record.opId });
      break;
    }
    try {
      await trackOne(shared, record, summary, stop);
    } catch (error) {
      deps.log('Fleet tracking failed for one op', {
        opId: record.opId,
        error: error instanceof Error ? error.name : 'unknown',
      });
    }
  }
  return summary;
}

async function trackOne(
  deps: FleetTrackingDeps,
  record: TrackingRecord,
  summary: FleetTrackingSummary,
  stop: (opId: string, reason: TrackingStopReason) => Promise<void>
): Promise<void> {
  const now = deps.now();
  if (now >= record.expiresAt) return stop(record.opId, 'expired');
  const op = await deps.readOp(record.opId);
  if (!op || op.deleted || op.endedAt !== null) return stop(record.opId, 'op-ended');
  if (op.bossId !== record.characterId) return stop(record.opId, 'boss-changed');
  const token = await deps.accessToken(record.characterId);
  if (token.kind === 'lost') return stop(record.opId, 'grant-lost');
  if (token.kind === 'retry') return;
  const outcome = await deps.readFleet(record.characterId, token.accessToken, op.fleetId);
  switch (outcome.kind) {
    case 'unreachable':
      return;
    case 'not-boss':
    case 'no-access':
      return stop(record.opId, outcome.kind);
    case 'fleet-gone': {
      if (op.fleetId === null) return stop(record.opId, 'not-boss');
      const goneReads = record.goneReads + 1;
      if (goneReads < FLEET_GONE_READS) return deps.setGoneReads(record.opId, goneReads);
      const held = await deps.readAttendance(record.opId);
      await deps.endOp(record.opId, held?.lastReadAt ?? now);
      return stop(record.opId, 'fleet-gone');
    }
    case 'members': {
      const held = (await deps.readAttendance(record.opId)) ?? EMPTY_ATTENDANCE;
      const startedAt = op.startedAt ?? now;
      const attendance = applyReading(held, outcome.members, now, startedAt);
      await deps.store(record.opId, outcome.fleetId, attendance);
      if (record.goneReads > 0) await deps.setGoneReads(record.opId, 0);
      summary.read += 1;
    }
  }
}
