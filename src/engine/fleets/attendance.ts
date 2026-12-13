import { DAY_MS, MINUTE_MS } from '../../lib/age';

export const FLEET_READ_INTERVAL_MS = MINUTE_MS;
export const MAX_READ_GAP_MS = 3 * MINUTE_MS;
export const ATTENDANCE_KEEP_DAYS = 365;

export interface FleetReading {
  characterId: number;
  shipTypeId: number;
  systemId: number;
  joinedAt: number;
}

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

export interface Attendance {
  pilots: AttendancePilot[];
  lastReadAt: number | null;
  gaps: { from: number; to: number }[];
}

export const EMPTY_ATTENDANCE: Attendance = { pilots: [], lastReadAt: null, gaps: [] };

export function applyReading(
  attendance: Attendance,
  members: readonly FleetReading[],
  readAt: number,
  startedAt: number
): Attendance {
  const previous = attendance.lastReadAt;
  const gapped = previous !== null && readAt - previous > MAX_READ_GAP_MS;
  const floor = gapped ? readAt : (previous ?? startedAt);
  const pilots = new Map(attendance.pilots.map((p) => [p.characterId, p.spans]));

  for (const member of members) {
    const spans = [...(pilots.get(member.characterId) ?? [])];
    const last = spans.at(-1);
    const stayed = !gapped && previous !== null && last?.to === previous;
    const { shipTypeId, systemId } = member;
    if (stayed && last.shipTypeId === shipTypeId && last.systemId === systemId) {
      spans[spans.length - 1] = { ...last, to: readAt };
    } else {
      const from = stayed ? previous : Math.min(readAt, Math.max(member.joinedAt, floor));
      spans.push({ from, to: readAt, shipTypeId, systemId });
    }
    pilots.set(member.characterId, spans);
  }

  return {
    pilots: [...pilots].map(([characterId, spans]) => ({ characterId, spans })),
    lastReadAt: readAt,
    gaps: gapped ? [...attendance.gaps, { from: previous, to: readAt }] : attendance.gaps,
  };
}

export function pilotMs(pilot: AttendancePilot): number {
  return pilot.spans.reduce((sum, span) => sum + (span.to - span.from), 0);
}

export function inFleetNow(attendance: Attendance): number[] {
  return attendance.pilots
    .filter((p) => p.spans.at(-1)?.to === attendance.lastReadAt)
    .map((p) => p.characterId);
}

export function expiredOpIds(
  ops: readonly { id: string; endedAt: number | null }[],
  now: number
): string[] {
  return ops
    .filter((op) => op.endedAt !== null && now - op.endedAt > ATTENDANCE_KEEP_DAYS * DAY_MS)
    .map((op) => op.id);
}
