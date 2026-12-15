import type { MiningTaxAssignmentRecord, PayeeRecord } from '@/db';
import { computeAssignmentValue } from '@/engine/miningTax/valuation';
import type { PayeeChangeInput } from './ledgerActions';
import { isBookRow } from './corpBook/corpRows';
import { allMembers, type DisplayRow, type GroupMember } from './groupRows';
import type { MoonMiningTaxRow } from './snapshot';

export type CombineBlocker =
  'too-few' | 'not-open' | 'mixed-character' | 'mixed-system' | 'multiple-groups' | 'mixed-terms';

export interface CombineTerms {
  payeeId: string;
  taxPct: number;
}

export type CombineEligibility =
  | {
      ok: true;
      rows: DisplayRow[];
      terms: CombineTerms | null;
    }
  | { ok: false; reason: CombineBlocker };

export function agreedTerms(
  assignments: readonly MiningTaxAssignmentRecord[]
): { ok: true; terms: CombineTerms | null } | { ok: false } {
  if (new Set(assignments.map((a) => `${a.payeeId ?? ''}:${a.taxPct}`)).size > 1) {
    return { ok: false };
  }
  const first = assignments[0];
  return {
    ok: true,
    terms: first?.payeeId === undefined ? null : { payeeId: first.payeeId, taxPct: first.taxPct },
  };
}

type RowTest = (dr: DisplayRow) => boolean;
const never: RowTest = () => false;

export function combineEligibility(
  selected: readonly DisplayRow[],
  isOrphaned: RowTest = never
): CombineEligibility {
  if (selected.length < 2) return { ok: false, reason: 'too-few' };
  if (
    selected.some(
      (dr) => isOrphaned(dr) || (dr.status !== 'outstanding' && dr.status !== 'unassigned')
    )
  ) {
    return { ok: false, reason: 'not-open' };
  }

  if (new Set(selected.map((dr) => dr.row.characterId)).size > 1) {
    return { ok: false, reason: 'mixed-character' };
  }
  if (new Set(selected.map((dr) => dr.row.entry.solarSystemId)).size > 1) {
    return { ok: false, reason: 'mixed-system' };
  }

  const groupIds = new Set(
    selected.map((dr) => dr.assignment?.groupId).filter((id): id is string => id !== undefined)
  );
  if (groupIds.size > 1) return { ok: false, reason: 'multiple-groups' };

  const agreed = agreedTerms(selected.flatMap((dr) => allMembers(dr)).map((m) => m.assignment));
  if (!agreed.ok) return { ok: false, reason: 'mixed-terms' };

  return { ok: true, rows: [...selected], terms: agreed.terms };
}

export function settleUpMembers(
  selected: readonly DisplayRow[],
  isOrphaned: RowTest = never
): GroupMember[] {
  return selected
    .filter((dr) => !isOrphaned(dr))
    .flatMap((dr) => allMembers(dr))
    .filter((m) => m.assignment.status === 'outstanding');
}

export function dismissableRows(selected: readonly DisplayRow[]): DisplayRow[] {
  return selected.filter((dr) => dr.assignment === null && dr.row.unassignedOreLines.length > 0);
}

export function isSelectableRow(dr: DisplayRow, orphaned = false): boolean {
  if (isBookRow(dr)) return false;
  if (dr.status === 'unassigned') return true;
  if (dr.assignment === null) return false;
  return orphaned || dr.status === 'outstanding';
}

export function payeeChangeInput(
  rows: readonly DisplayRow[],
  target: Pick<PayeeRecord, 'defaultTaxPct' | 'hubId'>,
  pricesFor: (hubId: string | undefined, date: string) => ReadonlyMap<number, number>
): Required<Pick<PayeeChangeInput, 'assignments' | 'create'>> {
  return {
    assignments: rows.flatMap((dr) => allMembers(dr).map((m) => m.assignment)),
    create: rows
      .filter((dr) => dr.assignment === null && dr.row.unassignedOreLines.length > 0)
      .map((dr) => {
        const { characterId, date, solarSystemId } = dr.row.entry;
        const oreLines = dr.row.unassignedOreLines;
        return {
          characterId,
          date,
          solarSystemId,
          oreLines,
          entryOreLines: dr.row.entry.oreLines,
          taxPct: target.defaultTaxPct,
          ...computeAssignmentValue(oreLines, pricesFor(target.hubId, date), target.defaultTaxPct),
        };
      }),
  };
}

export function sameSessionRows(
  rows: readonly DisplayRow[],
  row: MoonMiningTaxRow
): MoonMiningTaxRow[] {
  return rows
    .filter(
      (dr) =>
        !isBookRow(dr) &&
        dr.status === 'unassigned' &&
        dr.row.characterId !== row.characterId &&
        dr.row.entry.date === row.entry.date &&
        dr.row.entry.solarSystemId === row.entry.solarSystemId &&
        dr.row.unassignedOreLines.length > 0
    )
    .map((dr) => dr.row);
}
