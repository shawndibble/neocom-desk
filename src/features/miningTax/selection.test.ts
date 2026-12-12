import { describe, expect, it } from 'vitest';
import type { MiningTaxAssignmentRecord } from '@/db';
import type { DisplayRow } from './groupRows';
import type { MoonMiningTaxRow } from './snapshot';
import {
  agreedTerms,
  combineEligibility,
  dismissableRows,
  isSelectableRow,
  payeeChangeInput,
  sameSessionRows,
  settleUpMembers,
} from './selection';

const CHAR_A = 1;
const CHAR_B = 2;
const TYPE_A = 45490;

function assignment(overrides: Partial<MiningTaxAssignmentRecord> = {}): MiningTaxAssignmentRecord {
  return {
    id: 'a1',
    characterId: CHAR_A,
    date: '2026-09-04',
    solarSystemId: 1,
    payeeId: 'payee-1',
    oreLines: [{ typeId: TYPE_A, quantity: 100 }],
    taxPct: 10,
    estimatedValue: 1000,
    taxOwed: 100,
    status: 'outstanding',
    updatedAt: 1,
    ...overrides,
  };
}

function row(overrides: Partial<MoonMiningTaxRow> = {}): MoonMiningTaxRow {
  return {
    characterId: CHAR_A,
    characterName: 'Pilot',
    entry: { characterId: CHAR_A, date: '2026-09-04', solarSystemId: 1, oreLines: [] },
    assignments: [],
    unassignedOreLines: [],
    ...overrides,
  };
}

function assigned(id: string, overrides: Partial<MiningTaxAssignmentRecord> = {}): DisplayRow {
  const a = assignment({ id, ...overrides });
  return {
    key: a.id,
    row: row({
      characterId: a.characterId,
      entry: {
        characterId: a.characterId,
        date: a.date,
        solarSystemId: a.solarSystemId,
        oreLines: [],
      },
      assignments: [a],
    }),
    assignment: a,
    status: a.status === 'outstanding' ? 'outstanding' : 'needs-review',
  };
}

function unassigned(date: string, solarSystemId = 1, characterId = CHAR_A): DisplayRow {
  const r = row({
    characterId,
    entry: { characterId, date, solarSystemId, oreLines: [] },
    unassignedOreLines: [{ typeId: TYPE_A, quantity: 50 }],
  });
  return {
    key: `${characterId}:${date}:${solarSystemId}:unassigned`,
    row: r,
    assignment: null,
    status: 'unassigned',
  };
}

function grouped(groupId: string, primaryId: string, siblingIds: readonly string[]): DisplayRow {
  const primary = assigned(primaryId, { groupId });
  return {
    ...primary,
    groupMembers: siblingIds.map((id) => {
      const sibling = assigned(id, { groupId, date: '2026-09-05' });
      return { row: sibling.row, assignment: sibling.assignment as MiningTaxAssignmentRecord };
    }),
  };
}

describe('combineEligibility', () => {
  it('refuses a selection of fewer than two rows', () => {
    expect(combineEligibility([assigned('a1')])).toEqual({ ok: false, reason: 'too-few' });
    expect(combineEligibility([])).toEqual({ ok: false, reason: 'too-few' });
  });

  it('refuses paid rows', () => {
    const paid = { ...assigned('a2', { date: '2026-09-05' }), status: 'paid' as const };
    expect(combineEligibility([assigned('a1'), paid])).toEqual({ ok: false, reason: 'not-open' });
  });

  it('refuses owed rows whose Payee was deleted', () => {
    const orphan = assigned('a2', { date: '2026-09-05', payeeId: 'dead' });
    const isOrphaned = (dr: DisplayRow) => dr.assignment?.payeeId === 'dead';
    expect(combineEligibility([assigned('a1'), orphan], isOrphaned)).toEqual({
      ok: false,
      reason: 'not-open',
    });
  });

  it('combines three compatible ungrouped rows — the two-member cap was UI-only', () => {
    const result = combineEligibility([
      assigned('a1', { date: '2026-09-04' }),
      assigned('a2', { date: '2026-09-05' }),
      assigned('a3', { date: '2026-09-06' }),
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map((dr) => dr.key)).toEqual(['a1', 'a2', 'a3']);
    expect(result.terms).toEqual({ payeeId: 'payee-1', taxPct: 10 });
  });

  it('refuses rows from different characters', () => {
    const other = assigned('a2', { characterId: CHAR_B });
    expect(combineEligibility([assigned('a1'), other])).toEqual({
      ok: false,
      reason: 'mixed-character',
    });
  });

  it('refuses rows from different solar systems', () => {
    expect(combineEligibility([assigned('a1'), assigned('a2', { solarSystemId: 99 })])).toEqual({
      ok: false,
      reason: 'mixed-system',
    });
  });

  it('refuses assigned rows that disagree on Payee or tax %', () => {
    expect(combineEligibility([assigned('a1'), assigned('a2', { payeeId: 'payee-2' })])).toEqual({
      ok: false,
      reason: 'mixed-terms',
    });
    expect(combineEligibility([assigned('a1'), assigned('a2', { taxPct: 5 })])).toEqual({
      ok: false,
      reason: 'mixed-terms',
    });
  });

  it('refuses a selection spanning two existing groups, which would leave two half-groups', () => {
    expect(combineEligibility([grouped('g1', 'a1', ['a2']), grouped('g2', 'a3', ['a4'])])).toEqual({
      ok: false,
      reason: 'multiple-groups',
    });
  });

  it('adds ungrouped rows to a single existing group, passing only that group primary', () => {
    const group = grouped('g1', 'a1', ['a2']);
    const result = combineEligibility([group, assigned('a3', { date: '2026-09-06' })]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rows.map((dr) => dr.key)).toEqual(['a1', 'a3']);
  });

  it('reports no shared terms when every selected row is still unassigned', () => {
    const result = combineEligibility([unassigned('2026-09-04'), unassigned('2026-09-05')]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.terms).toBeNull();
  });

  it("adopts the assigned side's terms when mixing an unassigned row in", () => {
    const result = combineEligibility([
      assigned('a1', { payeeId: 'payee-9', taxPct: 7 }),
      unassigned('2026-09-05'),
    ]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.terms).toEqual({ payeeId: 'payee-9', taxPct: 7 });
  });

  it('checks terms across every member of a group, not just its primary', () => {
    const group = grouped('g1', 'a1', ['a2']);
    group.groupMembers = [
      {
        row: group.groupMembers![0].row,
        assignment: { ...group.groupMembers![0].assignment, payeeId: 'payee-2' },
      },
    ];

    expect(combineEligibility([group, assigned('a3')])).toEqual({
      ok: false,
      reason: 'mixed-terms',
    });
  });
});

describe('agreedTerms', () => {
  it('reports the shared Payee and rate', () => {
    expect(agreedTerms([assignment({ id: 'a1' }), assignment({ id: 'a2' })])).toEqual({
      ok: true,
      terms: { payeeId: 'payee-1', taxPct: 10 },
    });
  });

  it('reports no terms at all for an empty set — nobody is assigned yet', () => {
    expect(agreedTerms([])).toEqual({ ok: true, terms: null });
  });

  it('refuses a set that disagrees on Payee or rate', () => {
    expect(agreedTerms([assignment(), assignment({ payeeId: 'payee-2' })])).toEqual({ ok: false });
    expect(agreedTerms([assignment(), assignment({ taxPct: 5 })])).toEqual({ ok: false });
  });

  it('refuses two assigned rows that disagree even when the primary is unassigned', () => {
    const fromUnassignedPrimary = [
      assignment({ id: 'a2', payeeId: 'payee-1' }),
      assignment({ id: 'a3', payeeId: 'payee-2' }),
    ];
    expect(agreedTerms(fromUnassignedPrimary)).toEqual({ ok: false });
  });
});

describe('settleUpMembers', () => {
  it('expands a joined row to only its actually-outstanding members', () => {
    const group = grouped('g1', 'a1', ['a2']);
    group.groupMembers = [
      {
        row: group.groupMembers![0].row,
        assignment: { ...group.groupMembers![0].assignment, status: 'paid' },
      },
    ];

    expect(settleUpMembers([group]).map((m) => m.assignment.id)).toEqual(['a1']);
  });

  it('ignores rows with no Assignment at all', () => {
    expect(settleUpMembers([unassigned('2026-09-04')])).toEqual([]);
  });

  it('leaves out owed rows whose Payee was deleted', () => {
    const orphan = assigned('a2', { payeeId: 'dead' });
    const isOrphaned = (dr: DisplayRow) => dr.assignment?.payeeId === 'dead';
    expect(
      settleUpMembers([assigned('a1'), orphan], isOrphaned).map((m) => m.assignment.id)
    ).toEqual(['a1']);
  });
});

describe('dismissableRows', () => {
  it('keeps only the still-unassigned rows', () => {
    const rows = [unassigned('2026-09-04'), assigned('a1'), unassigned('2026-09-05')];

    expect(dismissableRows(rows).map((dr) => dr.key)).toEqual([
      `${CHAR_A}:2026-09-04:1:unassigned`,
      `${CHAR_A}:2026-09-05:1:unassigned`,
    ]);
  });
});

describe('isSelectableRow', () => {
  const withStatus = (status: DisplayRow['status']) => ({ ...assigned('a1'), status });

  it('takes owed and unassigned rows', () => {
    expect(isSelectableRow(assigned('a1'))).toBe(true);
    expect(isSelectableRow(unassigned('2026-09-04'))).toBe(true);
  });

  it('leaves out paid, dismissed, tracked and needs-review rows, unless their Payee is gone', () => {
    for (const status of ['paid', 'dismissed', 'tracked', 'needs-review'] as const) {
      expect(isSelectableRow(withStatus(status))).toBe(false);
    }
    expect(isSelectableRow(withStatus('needs-review'), true)).toBe(true);
    expect(isSelectableRow(withStatus('paid'), true)).toBe(true);
  });

  it('never takes a Corp Tax Book row', () => {
    const book = { ...assigned('a1'), corp: { kind: 'row' } } as DisplayRow;
    expect(isSelectableRow(book)).toBe(false);
  });
});

describe('payeeChangeInput', () => {
  const target = { id: 'p9', defaultTaxPct: 4, hubId: 'amarr' };

  it('moves every member of a combined row and assigns unassigned ore at the Payee’s rate', () => {
    const pricesFor = (hubId: string | undefined, date: string) =>
      new Map([[TYPE_A, hubId === 'amarr' && date === '2026-09-06' ? 10 : 0]]);
    const input = payeeChangeInput(
      [grouped('g', 'a1', ['a2']), unassigned('2026-09-06', 7, CHAR_B)],
      target,
      pricesFor
    );
    expect(input.assignments.map((a) => a.id)).toEqual(['a1', 'a2']);
    expect(input.create).toEqual([
      {
        characterId: CHAR_B,
        date: '2026-09-06',
        solarSystemId: 7,
        oreLines: [{ typeId: TYPE_A, quantity: 50 }],
        entryOreLines: [],
        taxPct: 4,
        estimatedValue: 500,
        taxOwed: 20,
      },
    ]);
  });
});

describe('sameSessionRows', () => {
  const rowOf = (characterId: number, date: string, solarSystemId: number): MoonMiningTaxRow => {
    const oreLines = [{ typeId: TYPE_A, quantity: 10 }];
    return {
      characterId,
      characterName: `Pilot ${characterId}`,
      entry: { characterId, date, solarSystemId, oreLines },
      assignments: [],
      unassignedOreLines: oreLines,
    };
  };
  const unassigned = (row: MoonMiningTaxRow): DisplayRow => ({
    key: `${row.characterId}|${row.entry.date}|${row.entry.solarSystemId}`,
    row,
    assignment: null,
    status: 'unassigned',
  });

  it("offers only other Characters' unassigned rows of the same day and system", () => {
    const open = rowOf(CHAR_A, '2026-09-04', 1);
    const alt = rowOf(CHAR_B, '2026-09-04', 1);
    const rows = [open, alt, rowOf(3, '2026-09-05', 1), rowOf(4, '2026-09-04', 2)].map(unassigned);

    expect(sameSessionRows(rows, open)).toEqual([alt]);
  });
});
