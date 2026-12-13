import type { KillItemGroup, KillItemLine } from '@/engine/losses/killItems';
import type { DoctrineCheckRecord } from '../srpTypes';

function counted(ids: readonly number[] | undefined): Map<number, number> {
  const left = new Map<number, number>();
  for (const id of ids ?? []) left.set(id, (left.get(id) ?? 0) + 1);
  return left;
}

export function doctrineMarks(
  groups: readonly KillItemGroup[],
  check: DoctrineCheckRecord | undefined
): Map<KillItemLine, number> {
  const marks = new Map<KillItemLine, number>();
  if (!check || check.status === 'not-checked') return marks;
  const diff = check.status === 'off-doctrine' ? check.diff : undefined;
  const modules = counted(diff?.extraModules);
  const rigs = counted(diff?.extraRigs);
  for (const { key, lines } of groups) {
    if (key === 'drones' || key === 'cargo' || key === 'other') continue;
    const extra = key === 'rig' ? rigs : modules;
    for (const line of lines) {
      if (line.isCharge) continue;
      const off = Math.min(line.quantity, extra.get(line.typeId) ?? 0);
      extra.set(line.typeId, (extra.get(line.typeId) ?? 0) - off);
      marks.set(line, off);
    }
  }
  return marks;
}

export function offDoctrineCount(check: DoctrineCheckRecord | undefined): number {
  if (check?.status !== 'off-doctrine' || !check.diff) return 0;
  return check.diff.extraModules.length + check.diff.extraRigs.length;
}
