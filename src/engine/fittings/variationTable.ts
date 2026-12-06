import {
  isUniformRow,
  type CompareAttributeGroup,
  type CompareCell,
} from '@/engine/market/attributeCompareMatrix';
import type { SwapChange } from './swapChanges';
import { STAT_DIGITS, type StatChange, type StatChangeKey } from './variationDelta';

const MIN_VARIANTS_PER_COLUMN = 2;
const MAX_STAT_COLUMNS = 4;
export const MAX_PICKED = 4;
export const MIN_COMPARE = 2;

export function statDeltaValue({ key, before, after }: StatChange): number {
  const factor = 10 ** STAT_DIGITS[key];
  return Math.round((after - before) * factor) / factor;
}

export function statChanges(delta: readonly SwapChange[] | null): StatChange[] {
  return (delta ?? []).flatMap((change) => (change.kind === 'stat' ? [change.change] : []));
}

export function statChangeFor(
  delta: readonly SwapChange[] | null,
  key: StatChangeKey
): StatChange | undefined {
  return statChanges(delta).find((change) => change.key === key);
}

export function rankedStatKeys(
  deltas: readonly (readonly SwapChange[] | null)[],
  minVariants: number
): StatChangeKey[] {
  const counts = new Map<StatChangeKey, number>();
  for (const delta of deltas) {
    for (const change of statChanges(delta)) {
      counts.set(change.key, (counts.get(change.key) ?? 0) + 1);
    }
  }
  return [...counts]
    .filter(([, count]) => count >= minVariants)
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key);
}

export function variationColumns(
  deltas: readonly (readonly SwapChange[] | null)[]
): StatChangeKey[] {
  return rankedStatKeys(deltas, MIN_VARIANTS_PER_COLUMN).slice(0, MAX_STAT_COLUMNS);
}

export function compareStatKeys(
  deltas: readonly (readonly SwapChange[] | null)[]
): StatChangeKey[] {
  return rankedStatKeys(deltas, 1);
}

export function foldedChanges(
  delta: readonly SwapChange[],
  columns: readonly StatChangeKey[]
): SwapChange[] {
  return delta.filter((change) => change.kind === 'role' || !columns.includes(change.change.key));
}

export interface OwnAttributeRow {
  key: string;
  name: string;
  category: string;
  cells: ReadonlyMap<number, CompareCell>;
}

export function changedAttributeRows(
  groups: readonly CompareAttributeGroup[],
  typeIds: readonly number[]
): OwnAttributeRow[] {
  return groups.flatMap((group) =>
    group.rows
      .filter((row) => row.kind === 'attribute' && !isUniformRow(row, typeIds))
      .map((row) => ({ key: row.key, name: row.name, category: group.category, cells: row.cells }))
  );
}

export function attributeCellDelta(
  row: OwnAttributeRow,
  typeId: number,
  baselineTypeId: number
): number | null {
  if (typeId === baselineTypeId) return null;
  const cell = row.cells.get(typeId);
  const baseline = row.cells.get(baselineTypeId);
  if (!cell || !baseline || cell.value === baseline.value) return null;
  return cell.value - baseline.value;
}
