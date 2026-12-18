import { type AttendancePilot } from '../../../functions/src/fleetModel';
import { DAY_MS, MINUTE_MS } from '../../lib/age';

export {
  applyReading,
  EMPTY_ATTENDANCE,
  inFleetNow,
  type FleetReading,
  MAX_READ_GAP_MS,
  type Attendance,
  type AttendancePilot,
  type AttendanceSpan,
} from '../../../functions/src/fleetModel';

export const FLEET_READ_INTERVAL_MS = MINUTE_MS;
export const ATTENDANCE_KEEP_DAYS = 365;

export function pilotMs(pilot: AttendancePilot): number {
  return pilot.spans.reduce((sum, span) => sum + (span.to - span.from), 0);
}

export function expiredOpIds(
  ops: readonly { id: string; endedAt: number | null }[],
  now: number
): string[] {
  return ops
    .filter((op) => op.endedAt !== null && now - op.endedAt > ATTENDANCE_KEEP_DAYS * DAY_MS)
    .map((op) => op.id);
}
