import { describe, expect, it } from 'vitest';
import { stopDiscs, tripSegments, type TripRow } from './tripSegments';

const THERA = 31000005;
const onMap = (id: number) => id !== THERA;
const gate = (systemId: number): TripRow => ({ systemId, entry: { kind: 'gate' } });

describe('tripSegments', () => {
  it('joins a run of gate jumps into one line', () => {
    const rows: TripRow[] = [{ systemId: 1, entry: null }, gate(2), gate(3)];
    expect(tripSegments([rows], onMap)).toEqual([{ kind: 'gate', ids: [1, 2, 3] }]);
  });

  it('splits at a change of way', () => {
    const rows: TripRow[] = [
      { systemId: 1, entry: null },
      gate(2),
      { systemId: 3, entry: { kind: 'bridge' } },
      gate(4),
      { systemId: 5, entry: { kind: 'jump' } },
    ];
    expect(tripSegments([rows], onMap)).toEqual([
      { kind: 'gate', ids: [1, 2] },
      { kind: 'bridge', ids: [2, 3] },
      { kind: 'gate', ids: [3, 4] },
      { kind: 'jump', ids: [4, 5] },
    ]);
  });

  it('draws a hole jump through Thera straight from exit to exit', () => {
    const rows: TripRow[] = [
      { systemId: 1, entry: null },
      { systemId: THERA, entry: { kind: 'hole' } },
      { systemId: 2, entry: { kind: 'hole' } },
      gate(3),
    ];
    expect(tripSegments([rows], onMap)).toEqual([
      { kind: 'hole', ids: [1, 2] },
      { kind: 'gate', ids: [2, 3] },
    ]);
  });

  it('breaks the line at a system outside a region view instead of bridging it', () => {
    const rows: TripRow[] = [{ systemId: 1, entry: null }, gate(2), gate(3), gate(4), gate(5)];
    const inRegion = (id: number) => id !== 3;
    expect(tripSegments([rows], inRegion, 'gap')).toEqual([
      { kind: 'gate', ids: [1, 2] },
      { kind: 'gate', ids: [4, 5] },
    ]);
  });

  it('keeps legs apart and skips a repeated system', () => {
    const a: TripRow[] = [{ systemId: 1, entry: null }, gate(2)];
    const b: TripRow[] = [{ systemId: 2, entry: null }, gate(2), gate(3)];
    expect(tripSegments([a, b], onMap)).toEqual([
      { kind: 'gate', ids: [1, 2] },
      { kind: 'gate', ids: [2, 3] },
    ]);
  });
});

describe('stopDiscs', () => {
  it('numbers the flown legs after the start', () => {
    expect(
      stopDiscs(
        1,
        [3, 2],
        [
          { from: 1, to: 2 },
          { from: 2, to: 3 },
        ],
        'S'
      )
    ).toEqual([
      { systemId: 1, label: 'S' },
      { systemId: 2, label: '1' },
      { systemId: 3, label: '2' },
    ]);
  });

  it('leaves the start a start when the trip returns to it', () => {
    expect(
      stopDiscs(
        1,
        [2],
        [
          { from: 1, to: 2 },
          { from: 2, to: 1 },
        ],
        'S'
      )
    ).toEqual([
      { systemId: 1, label: 'S' },
      { systemId: 2, label: '1' },
    ]);
  });

  it('uses the typed order while the route is not planned', () => {
    expect(stopDiscs(1, [3, 2], null, 'S')).toEqual([
      { systemId: 1, label: 'S' },
      { systemId: 3, label: '1' },
      { systemId: 2, label: '2' },
    ]);
  });

  it('has no start disc without a start', () => {
    expect(stopDiscs(null, [3], null, 'S')).toEqual([{ systemId: 3, label: '1' }]);
  });
});
