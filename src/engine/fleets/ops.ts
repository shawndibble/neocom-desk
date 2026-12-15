import { endedAtOf } from '../../../functions/src/fleetModel';
import { inFleetNow } from './attendance';
import type { FleetOp, FleetOpState, FleetSignUp, FleetWaiter } from './types';

export function opState(op: FleetOp, now = Date.now()): FleetOpState {
  if (endedAtOf(op, op.attendance.lastReadAt, now) !== null) return 'done';
  return op.startedAt !== null ? 'live' : 'planned';
}

export function settledOp<Op extends FleetOp>(op: Op, now: number): Op {
  const endedAt = endedAtOf(op, op.attendance.lastReadAt, now);
  return endedAt === op.endedAt ? op : { ...op, endedAt };
}

export function overLimit(signUps: readonly FleetSignUp[], limit: number): FleetSignUp[] {
  return signUps
    .filter((s) => s.answer === 'coming')
    .sort((a, b) => a.at - b.at)
    .slice(limit);
}

export function signUpQueue(op: FleetOp) {
  const overIds = new Set(overLimit(op.signUps, op.pilotLimit).map((s) => s.characterId));
  return {
    overIds,
    signedUp: op.signUps.length - (op.hasWaitlist ? overIds.size : 0),
    waiting: waitlistOf(op).length,
  };
}

export function waitlistOf(op: FleetOp): FleetWaiter[] {
  if (!op.hasWaitlist) return [];
  const inFleet = new Set(inFleetNow(op.attendance));
  const byPilot = new Map<number, FleetWaiter>();
  for (const waiter of [...overLimit(op.signUps, op.pilotLimit), ...op.waiting]) {
    if (!inFleet.has(waiter.characterId)) byPilot.set(waiter.characterId, waiter);
  }
  return [...byPilot.values()].sort((a, b) => a.at - b.at);
}

export interface FleetOpSummary {
  pilots: number;
  signedUp: number;
  turnedOut: number;
  walkIns: number[];
  lengthMs: number;
}

export function opSummary(op: FleetOp): FleetOpSummary {
  const seen = new Set(op.attendance.pilots.map((p) => p.characterId));
  const signed = new Set(op.signUps.map((s) => s.characterId));
  const end = op.endedAt ?? op.attendance.lastReadAt;
  return {
    pilots: seen.size,
    signedUp: signed.size,
    turnedOut: [...signed].filter((id) => seen.has(id)).length,
    walkIns: [...seen].filter((id) => !signed.has(id)),
    lengthMs: op.startedAt === null || end === null ? 0 : Math.max(0, end - op.startedAt),
  };
}

export interface FleetViewer {
  creator: boolean;
  boss: boolean;
}

export function viewerOf(op: FleetOp, myCharacterIds: ReadonlySet<number>): FleetViewer {
  return { creator: myCharacterIds.has(op.characterId), boss: myCharacterIds.has(op.bossId) };
}

export function opInvolves(op: FleetOp, characterIds: ReadonlySet<number>): boolean {
  return [
    op.characterId,
    op.bossId,
    ...op.signUps.map((s) => s.characterId),
    ...op.waiting.map((w) => w.characterId),
    ...op.attendance.pilots.map((p) => p.characterId),
  ].some((id) => characterIds.has(id));
}
