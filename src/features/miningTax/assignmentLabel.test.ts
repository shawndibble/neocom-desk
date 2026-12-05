import { describe, expect, it } from 'vitest';
import type { MiningTaxAssignmentRecord } from '@/db';
import {
  displayPlaceLabel,
  labelSuggestions,
  labelWithoutSystem,
  normalizeLabel,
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

describe('displayPlaceLabel', () => {
  const NOT = 'refinery not recorded yet';
  const row = (view: object) => ({ kind: 'row' as const, view });
  const open = (over = {}) => row({ open: true as const, ...over });

  it("prefers the Assignment's own label", () => {
    expect(
      displayPlaceLabel(
        { assignment: { label: 'Ainsan - Mine' }, corp: open({ refineryLabel: 'Coesite' }) },
        'Ainsan',
        NOT
      )
    ).toBe('Mine');
  });

  it("names an open corp row's refinery when the Assignment has no label", () => {
    expect(
      displayPlaceLabel(
        { corp: open({ structureId: 1, refineryLabel: 'Ainsan - Coesite Collector' }) },
        'Ainsan',
        NOT
      )
    ).toBe('Coesite Collector');
  });

  it('says the refinery is not recorded while an open corp row has none', () => {
    expect(displayPlaceLabel({ corp: open() }, 'Ainsan', NOT)).toBe(NOT);
  });

  it('adds nothing to a closed corp row, a book label row or a plain Assignment', () => {
    expect(
      displayPlaceLabel({ corp: row({ refineryLabel: 'Coesite' }) }, 'Ainsan', NOT)
    ).toBeUndefined();
    expect(displayPlaceLabel({ corp: { kind: 'label' } }, 'Ainsan', NOT)).toBeUndefined();
    expect(displayPlaceLabel({ assignment: null }, 'Ainsan', NOT)).toBeUndefined();
  });
});
