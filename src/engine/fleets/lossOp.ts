import { MAX_READ_GAP_MS, type AttendanceSpan } from './attendance';
import type { FleetOp } from './types';

export interface LossOp {
  op: FleetOp;
  span: AttendanceSpan;
}

const spansOf = (op: FleetOp, characterId: number) =>
  op.attendance.pilots.find((pilot) => pilot.characterId === characterId)?.spans ?? [];

export function lossOp(
  ops: readonly FleetOp[],
  characterId: number,
  killedAt: number
): LossOp | null {
  for (const op of ops) {
    const span = spansOf(op, characterId).find(
      (s) => killedAt >= s.from && killedAt <= s.to + MAX_READ_GAP_MS
    );
    if (span) return { op, span };
  }
  return null;
}

export function attendedBy(ops: readonly FleetOp[]): boolean {
  return ops.some((op) => op.attendance.pilots.length > 0);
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
        op.cancelledAt === null &&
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
