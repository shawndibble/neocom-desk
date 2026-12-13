import {
  MAX_READ_GAP_MS,
  type Attendance,
  type AttendancePilot,
} from '../../../functions/src/fleetModel';
import { DAY_MS, MINUTE_MS } from '../../lib/age';

export {
  inFleetNow,
  MAX_READ_GAP_MS,
  type Attendance,
  type AttendancePilot,
  type AttendanceSpan,
} from '../../../functions/src/fleetModel';

export const FLEET_READ_INTERVAL_MS = MINUTE_MS;
export const ATTENDANCE_KEEP_DAYS = 365;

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
