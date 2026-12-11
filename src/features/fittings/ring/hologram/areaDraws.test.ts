import { describe, expect, it } from 'vitest';
import { areaDraws, fillRuns, shownRuns } from './areaDraws';

describe('fillRuns', () => {
  it('fills a stretch from value and count pairs', () => {
    const into = new Uint8Array(6);
    expect(fillRuns([4, 2, 0, 1, 9, 1], into, 1, 5)).toBe(true);
    expect([...into]).toEqual([0, 4, 4, 0, 9, 0]);
  });

  it('refuses runs that do not cover the stretch exactly, or are not counts', () => {
    const into = new Uint8Array(4);
    expect(fillRuns([1, 3], into, 0, 4)).toBe(false);
    expect(fillRuns([1, 5], into, 0, 4)).toBe(false);
    expect(fillRuns([1, 4, 2], into, 0, 4)).toBe(false);
    expect(fillRuns([1.5, 4], into, 0, 4)).toBe(false);
    expect(fillRuns([1, -4], into, 0, 4)).toBe(false);
    expect(fillRuns([256, 4], into, 0, 4)).toBe(false);
    expect(fillRuns('1,4', into, 0, 4)).toBe(false);
  });
});

describe('areaDraws', () => {
  it('draws each part whole as the hull area when the skin lists no areas', () => {
    expect(areaDraws([3, 2], null)).toEqual([
      [{ type: 0, first: 0, count: 3 }],
      [{ type: 0, first: 3, count: 2 }],
    ]);
  });

  it('splits a part where its triangles change area', () => {
    expect(
      areaDraws(
        [5, 1],
        [
          [0, 2, 1, 2, 0, 1],
          [4, 1],
        ]
      )
    ).toEqual([
      [
        { type: 0, first: 0, count: 2 },
        { type: 1, first: 2, count: 2 },
        { type: 0, first: 4, count: 1 },
      ],
      [{ type: 4, first: 5, count: 1 }],
    ]);
  });

  it('ignores areas that do not add up to the hull it was given', () => {
    expect(areaDraws([3], [[0, 1, 1, 1]])).toEqual([[{ type: 0, first: 0, count: 3 }]]);
    expect(
      areaDraws(
        [3],
        [
          [0, 3],
          [1, 1],
        ]
      )
    ).toEqual([[{ type: 0, first: 0, count: 3 }]]);
  });

  it('follows the triangles that were kept when floating pieces were dropped', () => {
    const source = { triangles: Uint32Array.from([0, 3, 4]), parts: [5] };
    expect(areaDraws([3], [[0, 3, 1, 2]], source)).toEqual([
      [
        { type: 0, first: 0, count: 1 },
        { type: 1, first: 1, count: 2 },
      ],
    ]);
  });
});

describe('shownRuns', () => {
  it('joins the triangles of the parts that are shown into as few runs as they make', () => {
    const draws = [
      [
        { type: 0, first: 0, count: 2 },
        { type: 3, first: 2, count: 1 },
      ],
      [{ type: 0, first: 3, count: 4 }],
      [{ type: 1, first: 7, count: 2 }],
      [{ type: 0, first: 9, count: 1 }],
    ];
    expect(shownRuns(draws, [true, true, false, true])).toEqual([
      { first: 0, count: 7 },
      { first: 9, count: 1 },
    ]);
    expect(shownRuns(draws, [false, false, false, false])).toEqual([]);
  });
});
