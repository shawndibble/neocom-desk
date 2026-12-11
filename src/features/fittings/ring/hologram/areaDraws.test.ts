import { describe, expect, it } from 'vitest';
import { areaDraws } from './areaDraws';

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
