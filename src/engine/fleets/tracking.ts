import { applyReading } from './attendance';
import { opState } from './ops';
import type { FleetOp, FleetOutcome } from './types';

export const FLEET_GONE_READS = 3;

export function outcomeChange(op: FleetOp, outcome: FleetOutcome, now: number): Partial<FleetOp> {
  if (opState(op, now) !== 'live') return {};
  switch (outcome.kind) {
    case 'members':
      return {
        fleetId: outcome.fleetId,
        trackStatus: 'tracking',
        goneReads: 0,
        attendance: applyReading(op.attendance, outcome.members, now, op.startedAt!),
      };
    case 'fleet-gone': {
      if (op.fleetId === null) return { trackStatus: 'not-boss', goneReads: 0 };
      const goneReads = (op.goneReads ?? 0) + 1;
      return goneReads < FLEET_GONE_READS
        ? { trackStatus: 'fleet-gone', goneReads }
        : { endedAt: op.attendance.lastReadAt ?? now, trackStatus: 'off', goneReads: 0 };
    }
    default:
      return { trackStatus: outcome.kind, goneReads: 0 };
  }
}
