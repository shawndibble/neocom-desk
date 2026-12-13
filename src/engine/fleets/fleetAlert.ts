import { MINUTE_MS } from '../../lib/age';
import type { FleetOp } from './types';

export const FLEET_OP_ALERT_LEAD_MS = 30 * MINUTE_MS;

export interface FleetAlertEntry {
  opId: string;
  title: string;
  startsAt: number;
}

export interface FleetAlertSnapshot {
  entries: readonly FleetAlertEntry[];
  nowMs: number;
}

export interface FleetOpStartingFire {
  eventId: 'fleetOpStarting';
  characterId: number;
  opId: string;
  title: string;
  startsAt: number;
}

export function fleetAlertEntries(ops: readonly FleetOp[], characterId: number): FleetAlertEntry[] {
  return ops
    .filter(
      (op) =>
        op.cancelledAt === null &&
        op.startedAt === null &&
        (op.characterId === characterId || op.signUps.some((s) => s.characterId === characterId))
    )
    .map((op) => ({ opId: op.id, title: op.name, startsAt: op.startsAt }));
}

export function diffFleetOpStarting(
  characterId: number,
  prev: FleetAlertSnapshot | undefined,
  next: FleetAlertSnapshot
): FleetOpStartingFire[] {
  if (!prev) return [];
  return next.entries
    .filter(({ startsAt }) => {
      const due = startsAt - FLEET_OP_ALERT_LEAD_MS;
      return due <= next.nowMs && due > prev.nowMs && startsAt > next.nowMs;
    })
    .map((entry) => ({ eventId: 'fleetOpStarting', characterId, ...entry }));
}
