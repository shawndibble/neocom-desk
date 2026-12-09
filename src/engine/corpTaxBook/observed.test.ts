import { describe, it, expect } from 'vitest';
import {
  groupObservedEntries,
  knownRefinery,
  refineryNamedBy,
  mergeObservedRows,
  observedRowKey,
  readObservedRow,
} from './observed';
import type { ObservedMiningEntry, ObservedRow } from './types';

const ORE_A = 45490;
const ORE_B = 45491;
const BRIMFUL_A = 46280;
const ATHANOR = 1_000_000_000_001;
const TATARA = 1_000_000_000_002;

function row(overrides: Partial<ObservedRow> = {}): ObservedRow {
  return {
    structureId: ATHANOR,
    characterId: 90000001,
    recordedCorporationId: 98000001,
    typeId: ORE_A,
    date: '2026-07-12',
    quantity: 1000,
    cachedAt: '2026-07-12T10:00:00Z',
    ...overrides,
  };
}

describe('mergeObservedRows', () => {
  it('adds a row it has never seen', () => {
    const { rows, changed } = mergeObservedRows([], [row()]);
    expect(rows).toEqual([row()]);
    expect(changed).toEqual([row()]);
  });

  it('keys rows by miner + ore + day + structure, so each of those keeps its own row', () => {
    const fresh = [
      row(),
      row({ characterId: 90000002 }),
      row({ typeId: ORE_B }),
      row({ date: '2026-07-13' }),
      row({ structureId: TATARA }),
    ];
    const { rows } = mergeObservedRows([], fresh);
    expect(rows).toHaveLength(5);
    expect(new Set(rows.map(observedRowKey)).size).toBe(5);
  });

  it('upserts a growing quantity rather than appending a second row', () => {
    const later = row({ quantity: 2500, cachedAt: '2026-07-12T12:00:00Z' });
    const { rows, changed } = mergeObservedRows([row()], [later]);
    expect(rows).toEqual([later]);
    expect(changed).toEqual([later]);
  });

  it('never lets a quantity go down', () => {
    const existing = row({ quantity: 2500 });
    const smaller = row({ quantity: 1200, cachedAt: '2026-07-12T12:00:00Z' });
    const { rows, changed } = mergeObservedRows([existing], [smaller]);
    expect(rows[0].quantity).toBe(2500);
    expect(changed).toEqual([]);
  });

  it('ignores a row from an ESI cache older than the one already stored', () => {
    const existing = row({ quantity: 1000, cachedAt: '2026-07-12T12:00:00Z' });
    const stale = row({
      quantity: 3000,
      recordedCorporationId: 1,
      cachedAt: '2026-07-12T11:00:00Z',
    });
    const { rows, changed } = mergeObservedRows([existing], [stale]);
    expect(rows).toEqual([existing]);
    expect(changed).toEqual([]);
  });

  it('reports an unchanged row as unchanged', () => {
    const same = row({ cachedAt: '2026-07-12T12:00:00Z' });
    const { changed } = mergeObservedRows([row()], [same]);
    expect(changed).toEqual([]);
  });

  it('keeps rows the fresh read no longer lists — ESI retention is not ours', () => {
    const old = row({ date: '2026-04-01' });
    const { rows } = mergeObservedRows([old], [row()]);
    expect(rows).toHaveLength(2);
  });
});

describe('groupObservedEntries', () => {
  it('takes the recorded corporation from the freshest row when a character changed corp mid-day', () => {
    const [entry] = groupObservedEntries([
      row({ typeId: ORE_A }),
      row({ typeId: ORE_B, recordedCorporationId: 1, cachedAt: '2026-07-12T13:00:00Z' }),
    ]);
    expect(entry.recordedCorporationId).toBe(1);
    expect(entry.cachedAt).toBe('2026-07-12T13:00:00Z');
  });

  it('settles one read listing both corps by the higher corporation id, in either order', () => {
    const both = [row({ typeId: ORE_A }), row({ typeId: ORE_B, recordedCorporationId: 98000009 })];
    expect(groupObservedEntries(both)[0].recordedCorporationId).toBe(98000009);
    expect(groupObservedEntries([...both].reverse())[0].recordedCorporationId).toBe(98000009);
  });

  it('sums one character at one refinery on one day into an Observed Mining Entry, per ore type', () => {
    const entries = groupObservedEntries([
      row({ typeId: ORE_B, quantity: 50 }),
      row({ typeId: ORE_A, quantity: 100 }),
      row({ structureId: TATARA, quantity: 7 }),
      row({ date: '2026-07-11', quantity: 9 }),
    ]);
    expect(entries).toEqual([
      {
        characterId: 90000001,
        recordedCorporationId: 98000001,
        structureId: ATHANOR,
        date: '2026-07-11',
        cachedAt: '2026-07-12T10:00:00Z',
        oreLines: [{ typeId: ORE_A, quantity: 9 }],
      },
      {
        characterId: 90000001,
        recordedCorporationId: 98000001,
        structureId: ATHANOR,
        date: '2026-07-12',
        cachedAt: '2026-07-12T10:00:00Z',
        oreLines: [
          { typeId: ORE_A, quantity: 100 },
          { typeId: ORE_B, quantity: 50 },
        ],
      },
      {
        characterId: 90000001,
        recordedCorporationId: 98000001,
        structureId: TATARA,
        date: '2026-07-12',
        cachedAt: '2026-07-12T10:00:00Z',
        oreLines: [{ typeId: ORE_A, quantity: 7 }],
      },
    ]);
  });
});

describe('readObservedRow', () => {
  it('reads a stored row with the system, moon and Extraction it was stamped with', () => {
    expect(
      readObservedRow({
        structureId: 1,
        characterId: 2,
        recordedCorporationId: 3,
        typeId: 4,
        quantity: 5,
        date: '2026-10-17',
        cachedAt: '2026-10-18T00:00:00Z',
        solarSystemId: 30003838,
        moonId: 40000001,
        extractionId: '1_1760000000000',
      })
    ).toMatchObject({ solarSystemId: 30003838, moonId: 40000001, extractionId: '1_1760000000000' });
  });

  it('is null for what is not a row', () => {
    expect(readObservedRow({ structureId: 1 })).toBeNull();
    expect(
      readObservedRow({ structureId: 1, characterId: 2, typeId: 4, quantity: 'x', date: 'd' })
    ).toBeNull();
  });
});

describe('knownRefinery', () => {
  const at = (structureId: number, typeId: number): ObservedMiningEntry => ({
    characterId: 1,
    recordedCorporationId: 2,
    structureId,
    date: '2026-12-01',
    solarSystemId: 3,
    oreLines: [{ typeId, quantity: 10 }],
  });

  it('is the one refinery where the ore was mined', () => {
    expect(knownRefinery([at(10, ORE_A), at(20, ORE_B)], [ORE_A])).toBe(10);
  });

  it("is the system's only refinery when no mining ties the ore to one", () => {
    expect(knownRefinery([at(10, ORE_B)], [ORE_A])).toBe(10);
  });

  it('is the refinery that yielded a variant of the ore while none yielded the ore itself', () => {
    expect(knownRefinery([at(10, BRIMFUL_A), at(20, ORE_B)], [ORE_A])).toBe(10);
  });

  it('prefers the one refinery that yielded the exact ore over one that yielded its variant', () => {
    expect(knownRefinery([at(10, ORE_A), at(20, BRIMFUL_A)], [BRIMFUL_A])).toBe(20);
  });

  it('is unknown while the ore or the system leaves two refineries', () => {
    expect(knownRefinery([at(10, ORE_A), at(20, ORE_A)], [ORE_A])).toBeUndefined();
    expect(knownRefinery([at(10, ORE_B), at(20, ORE_B)], [ORE_A])).toBeUndefined();
    expect(knownRefinery([], [ORE_A])).toBeUndefined();
  });
});

describe('refineryNamedBy', () => {
  const seen = (structureId: number): ObservedMiningEntry => ({
    characterId: 1,
    recordedCorporationId: 2,
    structureId,
    date: '2026-12-01',
    solarSystemId: 3,
    oreLines: [{ typeId: ORE_A, quantity: 10 }],
  });
  const names = { 10: 'Ainsan - Palomino Prospecting', 20: 'SSG Qpef' };

  it('finds the refinery a label names, with or without the system prefix on either side', () => {
    expect(refineryNamedBy('SSG Qpef', [seen(10), seen(20)], names)).toBe(20);
    expect(refineryNamedBy('Palomino Prospecting', [seen(10), seen(20)], names)).toBe(10);
    expect(refineryNamedBy('Ainsan - SSG Qpef', [seen(10), seen(20)], names)).toBe(20);
    expect(refineryNamedBy(' Ainsan - Palomino Prospecting ', [seen(10)], names)).toBe(10);
  });

  it('is unknown when the label is blank or names no refinery seen', () => {
    expect(refineryNamedBy(undefined, [seen(10)], names)).toBeUndefined();
    expect(refineryNamedBy('  ', [seen(10)], names)).toBeUndefined();
    expect(refineryNamedBy('Somewhere Else', [seen(10), seen(20)], names)).toBeUndefined();
    expect(refineryNamedBy('SSG Qpef', [seen(10)], names)).toBeUndefined();
  });
});
