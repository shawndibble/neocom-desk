import { describe, expect, it } from 'vitest';
import type { SwapChange } from './swapChanges';
import {
  attributeCellDelta,
  changedAttributeRows,
  compareStatKeys,
  foldedChanges,
  rankedStatKeys,
  statChangeFor,
  statChanges,
  statDeltaValue,
  variationColumns,
} from './variationTable';
import type { CompareAttributeGroup } from '@/engine/market/attributeCompareMatrix';

const stat = (
  key: 'cpuUsed' | 'powergridUsed' | 'ehp' | 'maxVelocity',
  before: number,
  after: number
): SwapChange => ({
  kind: 'stat',
  change: { key, before, after },
});

const role: SwapChange = { kind: 'role', change: { key: 'burstReload', before: 3, after: 2 } };

describe('statDeltaValue', () => {
  it('rounds the difference to the stat digits', () => {
    expect(statDeltaValue({ key: 'cpuUsed', before: 10, after: 8.3 })).toBe(-1.7);
    expect(statDeltaValue({ key: 'ehp', before: 5000, after: 5000.4 })).toBe(0);
  });
});

describe('statChanges', () => {
  it('keeps only stat changes and tolerates a loading row', () => {
    expect(statChanges(null)).toEqual([]);
    expect(statChanges([stat('ehp', 1, 2), role])).toEqual([{ key: 'ehp', before: 1, after: 2 }]);
  });
});

describe('statChangeFor', () => {
  it('finds the change for one stat, or nothing', () => {
    const delta = [stat('ehp', 1, 2), role];
    expect(statChangeFor(delta, 'ehp')).toEqual({ key: 'ehp', before: 1, after: 2 });
    expect(statChangeFor(delta, 'cpuUsed')).toBeUndefined();
    expect(statChangeFor(null, 'ehp')).toBeUndefined();
  });
});

describe('compareStatKeys', () => {
  it('lists every stat any variant changes', () => {
    expect(compareStatKeys([[stat('ehp', 1, 2)], [stat('cpuUsed', 5, 4)]])).toEqual([
      'ehp',
      'cpuUsed',
    ]);
  });
});

describe('rankedStatKeys', () => {
  it('orders stats by how many variants change them, ties by first appearance', () => {
    const deltas = [
      [stat('powergridUsed', 5, 4), stat('ehp', 1, 2)],
      [stat('cpuUsed', 5, 4), stat('powergridUsed', 5, 4)],
      [stat('cpuUsed', 5, 4)],
      null,
    ];
    expect(rankedStatKeys(deltas, 1)).toEqual(['powergridUsed', 'cpuUsed', 'ehp']);
    expect(rankedStatKeys(deltas, 2)).toEqual(['powergridUsed', 'cpuUsed']);
  });
});

describe('variationColumns', () => {
  it('drops stats that only one variant changes', () => {
    const deltas = [[stat('cpuUsed', 5, 4), stat('ehp', 1, 2)], [stat('cpuUsed', 5, 3)]];
    expect(variationColumns(deltas)).toEqual(['cpuUsed']);
  });

  it('caps the columns at four', () => {
    const many = [
      stat('cpuUsed', 5, 4),
      stat('powergridUsed', 5, 4),
      stat('ehp', 1, 2),
      stat('maxVelocity', 1, 2),
      { kind: 'stat', change: { key: 'agility', before: 1, after: 2 } } satisfies SwapChange,
    ];
    expect(variationColumns([many, many])).toHaveLength(4);
  });

  it('is empty while every row is loading', () => {
    expect(variationColumns([null, null])).toEqual([]);
  });
});

describe('foldedChanges', () => {
  it('returns every change that has no column, role changes included', () => {
    const delta = [stat('cpuUsed', 5, 4), stat('ehp', 1, 2), role];
    expect(foldedChanges(delta, ['cpuUsed'])).toEqual([stat('ehp', 1, 2), role]);
  });
});

const cell = (value: number, displayValue?: string) => ({ value, unit: null, displayValue });

describe('changedAttributeRows', () => {
  const groups: CompareAttributeGroup[] = [
    {
      category: 'Worth',
      rows: [
        {
          key: 'price',
          name: 'Price',
          kind: 'price',
          cells: new Map([
            [1, cell(5)],
            [2, cell(9)],
          ]),
        },
      ],
    },
    {
      category: 'Propulsion',
      rows: [
        {
          key: 'attr:1',
          name: 'Max velocity bonus',
          kind: 'attribute',
          cells: new Map([
            [1, cell(505)],
            [2, cell(545)],
          ]),
        },
        {
          key: 'attr:2',
          name: 'Capacitor use',
          kind: 'attribute',
          cells: new Map([
            [1, cell(120)],
            [2, cell(120)],
          ]),
        },
      ],
    },
  ];

  it('keeps only attribute rows that differ between the compared items', () => {
    const rows = changedAttributeRows(groups, [1, 2]);
    expect(rows.map((row) => [row.category, row.name])).toEqual([
      ['Propulsion', 'Max velocity bonus'],
    ]);
  });

  it('keeps a row when one item lacks the attribute', () => {
    const lacking: CompareAttributeGroup[] = [
      {
        category: 'A',
        rows: [
          { key: 'attr:3', name: 'Only fitted', kind: 'attribute', cells: new Map([[1, cell(1)]]) },
        ],
      },
    ];
    expect(changedAttributeRows(lacking, [1, 2])).toHaveLength(1);
  });
});

describe('attributeCellDelta', () => {
  const row = {
    key: 'k',
    name: 'n',
    category: 'c',
    cells: new Map([
      [1, cell(505)],
      [2, cell(545)],
      [3, cell(505)],
    ]),
  };

  it('is the signed difference to the baseline', () => {
    expect(attributeCellDelta(row, 2, 1)).toBe(40);
  });

  it('is null for the baseline itself, an unchanged value and a missing cell', () => {
    expect(attributeCellDelta(row, 1, 1)).toBeNull();
    expect(attributeCellDelta(row, 3, 1)).toBeNull();
    expect(attributeCellDelta(row, 9, 1)).toBeNull();
  });
});
