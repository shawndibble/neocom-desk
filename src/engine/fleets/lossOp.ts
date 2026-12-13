import { inTrackingGap } from '../../../functions/src/fleetModel';
import { MAX_READ_GAP_MS, type AttendanceSpan } from './attendance';
import type { FleetOp } from './types';

export interface LossOp {
  op: FleetOp;
  span: AttendanceSpan;
}

const spansOf = (op: FleetOp, characterId: number) =>
  op.attendance.pilots.find((pilot) => pilot.characterId === characterId)?.spans ?? [];

const covers = (span: AttendanceSpan, at: number) =>
  at >= span.from && at <= span.to + MAX_READ_GAP_MS;

export function lossOp(
  ops: readonly FleetOp[],
  characterId: number,
  killedAt: number
): LossOp | null {
  for (const op of ops) {
    const span = spansOf(op, characterId).find((s) => covers(s, killedAt));
    if (span) return { op, span };
  }
  return null;
}

export type TrackedLoss = LossOp | 'untracked' | null;

export function trackedLoss(
  ops: readonly FleetOp[],
  characterId: number,
  killedAt: number
): TrackedLoss {
  const tracked = ops.filter(
    (op) => op.audience.kind === 'corp' && op.attendance.pilots.length > 0
  );
  const match = lossOp(tracked, characterId, killedAt);
  if (match) return match;
  const since = Math.min(...tracked.map((op) => op.startedAt ?? op.startsAt));
  return killedAt >= since ? 'untracked' : null;
}

export function pilotOps(
  ops: readonly FleetOp[],
  characterId: number,
  since: number,
  now: number
): FleetOp[] {
  return ops
    .filter(
      (op) =>
        op.startsAt >= since &&
        op.startsAt <= now &&
        (spansOf(op, characterId).length > 0 ||
          op.signUps.some((s) => s.characterId === characterId))
    )
    .sort((a, b) => b.startsAt - a.startsAt);
}

export interface ClaimOp {
  id: string;
  name: string;
  span: AttendanceSpan | null;
}

export function claimOp(
  picked: { id: string; name: string } | undefined,
  tracked: LossOp | 'untracked' | null
): ClaimOp | 'untracked' | null {
  const match = tracked !== null && tracked !== 'untracked' ? tracked : null;
  if (picked) return { ...picked, span: match?.op.id === picked.id ? match.span : null };
  if (match) return { id: match.op.id, name: match.op.name, span: match.span };
  return tracked === 'untracked' ? 'untracked' : null;
}

export type ClaimOpFlag = 'not-seen' | 'other-hull' | null;

export type AttendanceFlag = 'not-seen' | 'other-hull' | 'tracking-gap';

export function attendanceFlags(
  op: FleetOp,
  loss: { characterId: number; killedAt: number; hullTypeId: number },
  now: number
): AttendanceFlag[] {
  const spans = spansOf(op, loss.characterId);
  const then = spans.filter((span) => covers(span, loss.killedAt));
  const gap = inTrackingGap(op, loss.killedAt, now);
  const flags: AttendanceFlag[] = [];
  if (then.length === 0) {
    if (!gap || spans.length === 0) flags.push('not-seen');
  } else if (!then.some((span) => span.shipTypeId === loss.hullTypeId)) {
    flags.push('other-hull');
  }
  if (gap) flags.push('tracking-gap');
  return flags;
}

export function claimOpFlag(
  ops: readonly FleetOp[],
  claim: {
    characterId: number;
    killedAt: number;
    hullTypeId: number;
    fleetOp?: { id: string };
  },
  mine: ReadonlySet<number>,
  now = Date.now()
): ClaimOpFlag {
  const { characterId, killedAt, fleetOp } = claim;
  const op = fleetOp
    ? ops.find((entry) => entry.id === fleetOp.id)
    : lossOp(ops, characterId, killedAt)?.op;
  if (!op || op.attendance.pilots.length === 0) return null;
  const readInFull = mine.has(op.characterId) || mine.has(op.bossId) || op.audience.kind === 'corp';
  if (!readInFull) return null;
  return attendanceFlags(op, claim, now).find((flag) => flag !== 'tracking-gap') ?? null;
}
