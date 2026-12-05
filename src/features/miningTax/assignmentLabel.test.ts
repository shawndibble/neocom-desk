import { describe, expect, it } from 'vitest';
import type { MiningTaxAssignmentRecord } from '@/db';
import type { DisplayRow } from './groupRows';
import {
  displayPlaceLabel,
  labelSuggestions,
  labelWithoutSystem,
  normalizeLabel,
  rowPlaceLabel,
} from './assignmentLabel';

function a(over: Partial<MiningTaxAssignmentRecord>): MiningTaxAssignmentRecord {
  return {
    id: 'x',
    characterId: 1,
    date: '2026-09-01',
    solarSystemId: 1,
    payeeId: 'p1',
    oreLines: [],
    taxPct: 5,
    estimatedValue: 0,
    taxOwed: 0,
    status: 'outstanding',
    updatedAt: 1,
    ...over,
  };
}

describe('normalizeLabel', () => {
  it('trims, and turns blank or missing into undefined', () => {
    expect(normalizeLabel('  Athanor  ')).toBe('Athanor');
    expect(normalizeLabel('   ')).toBeUndefined();
    expect(normalizeLabel(undefined)).toBeUndefined();
  });
});

describe('labelSuggestions', () => {
  it('lists distinct labels already used for the same Payee and system, most recent first', () => {
    const rows = [
      a({ label: 'Moon 1', date: '2026-09-01' }),
      a({ label: 'Moon 2', date: '2026-09-03' }),
      a({ label: 'Moon 1', date: '2026-09-02' }),
    ];
    expect(labelSuggestions(rows, 'p1', 1)).toEqual(['Moon 2', 'Moon 1']);
  });

  it('ignores other Payees, other systems and unlabelled rows', () => {
    const rows = [
      a({ label: 'Other payee', payeeId: 'p2' }),
      a({ label: 'Other system', solarSystemId: 2 }),
      a({}),
    ];
    expect(labelSuggestions(rows, 'p1', 1)).toEqual([]);
  });
});

describe('labelWithoutSystem', () => {
  it("drops the row's own system prefix", () => {
    expect(labelWithoutSystem('Ainsan - Foil Finish Foundry', 'Ainsan')).toBe(
      'Foil Finish Foundry'
    );
  });
  it('keeps a label that names another system or has no prefix', () => {
    expect(labelWithoutSystem('Talidal - Spe-18', 'Ainsan')).toBe('Talidal - Spe-18');
    expect(labelWithoutSystem('Coesite Collector', 'Ainsan')).toBe('Coesite Collector');
  });
});

describe('rowPlaceLabel', () => {
  const NOT = 'refinery not recorded yet';
  const open = (over = {}) => ({ open: true as const, ...over });

  it("prefers the Assignment's own label", () => {
    expect(
      rowPlaceLabel(
        { assignmentLabel: 'Ainsan - Mine', corp: open({ refineryLabel: 'Coesite' }) },
        'Ainsan',
        NOT
      )
    ).toBe('Mine');
  });

  it("names an open corp row's refinery when the Assignment has no label", () => {
    expect(
      rowPlaceLabel(
        { corp: open({ structureId: 1, refineryLabel: 'Ainsan - Coesite Collector' }) },
        'Ainsan',
        NOT
      )
    ).toBe('Coesite Collector');
  });

  it('says the refinery is not recorded while an open corp row has none', () => {
    expect(rowPlaceLabel({ corp: open() }, 'Ainsan', NOT)).toBe(NOT);
  });

  it('adds nothing to a closed corp row or a plain Assignment', () => {
    expect(rowPlaceLabel({ corp: { refineryLabel: 'Coesite' } }, 'Ainsan', NOT)).toBeUndefined();
    expect(rowPlaceLabel({}, 'Ainsan', NOT)).toBeUndefined();
  });
});

describe('displayPlaceLabel', () => {
  it("reads a display row's Assignment label, then its open corp row's refinery", () => {
    const view = { open: true as const, structureId: 1, refineryLabel: 'Coesite Collector' };
    const corp = { kind: 'row' as const, view } as unknown as NonNullable<DisplayRow['corp']>;
    expect(displayPlaceLabel({ corp }, 'Ainsan', 'x')).toBe('Coesite Collector');
    expect(displayPlaceLabel({ corp, assignment: { label: 'Mine' } }, 'Ainsan', 'x')).toBe('Mine');
  });
});
