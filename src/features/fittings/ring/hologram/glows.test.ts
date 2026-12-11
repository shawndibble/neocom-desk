import { describe, expect, it } from 'vitest';
import { MAX_GLOWS, moveGlows, packGlows, slidPlace } from './glows';

const BOX = [2, 0, 0, 0.5, 0, 4, 0, 0.5, 0, 0, 8, 0.5];
const glow = (
  over: Partial<Record<'kind' | 'repeats' | 'turn' | 'tint', number>> & {
    scroll?: [number, number];
    offset?: [number, number];
  } = {}
) => [
  ...BOX,
  over.kind ?? 0,
  over.repeats ?? 0,
  ...(over.scroll ?? [0, 0]),
  over.turn ?? 0,
  ...(over.offset ?? [0, 0]),
  over.tint ?? 0,
];
const TINTS = [
  [0.25, 0.5, 0.75],
  [1, 2, 3],
];
const close = (values: Float32Array) =>
  [...values].map((value) => Math.round(value * 1e4) / 1e4 || 0);

describe('packGlows', () => {
  it('writes each decal as its box rows, its look and the colour its tint names', () => {
    const [set] = packGlows(
      [{ maps: ['mask', 'glow'], items: [glow({ kind: 1, repeats: 2.5, scroll: [0, 0.15] })] }],
      TINTS
    );
    expect(set?.maps).toEqual(['mask', 'glow']);
    expect(set?.count).toBe(1);
    expect([...set!.rows]).toEqual(BOX);
    expect([...set!.looks]).toEqual([1, 2.5, 0, 1]);
    expect([...set!.hues]).toEqual([0.25, 0.5, 0.75]);
  });

  it('marks which way each axis of the glow map slides: with, against or not at all', () => {
    const [set] = packGlows(
      [{ maps: ['mask', 'glow'], items: [glow({ scroll: [-0.5, 0] }), glow({ scroll: [2, -3] })] }],
      TINTS
    );
    expect([...set!.looks]).toEqual([0, 0, -1, 0, 0, 0, 1, -1]);
  });

  it('keeps the sets apart, each with its own maps and colours', () => {
    const packed = packGlows(
      [
        { maps: ['ring', 'pulse'], items: [glow(), glow({ tint: 1 })] },
        { maps: ['bar', 'white'], items: [glow({ tint: 1 })] },
      ],
      TINTS
    );
    expect(packed.map((set) => [set.maps[0], set.count])).toEqual([
      ['ring', 2],
      ['bar', 1],
    ]);
    expect([...packed[0]!.hues]).toEqual([0.25, 0.5, 0.75, 1, 2, 3]);
    expect([...packed[1]!.hues]).toEqual([1, 2, 3]);
  });

  it('leaves out what it cannot draw: a set without its two maps, a short or broken decal, an unknown tint', () => {
    const packed = packGlows(
      [
        { maps: ['mask'], items: [glow()] },
        {
          maps: ['mask', 'glow'],
          items: [glow().slice(1), glow({ tint: 7 }), [...glow().slice(0, 19), Number.NaN], glow()],
        },
        { maps: ['mask', 'glow'], items: [glow({ tint: 7 })] },
      ],
      TINTS
    );
    expect(packed).toHaveLength(1);
    expect(packed[0]?.count).toBe(1);
  });

  it('stops at the most decals a hull may carry', () => {
    const items = Array.from({ length: MAX_GLOWS - 1 }, () => glow());
    const packed = packGlows(
      [
        { maps: ['a', 'b'], items },
        { maps: ['c', 'd'], items: [glow(), glow()] },
        { maps: ['e', 'f'], items: [glow()] },
      ],
      TINTS
    );
    expect(packed.map((set) => set.count)).toEqual([MAX_GLOWS - 1, 1]);
  });

  it('gives nothing for a skin without glow decals', () => {
    expect(packGlows([], [])).toEqual([]);
  });
});

describe('moveGlows', () => {
  const [set] = packGlows(
    [
      {
        maps: ['mask', 'glow'],
        items: [
          glow({ scroll: [0, 0.15], offset: [0.25, 0.5] }),
          glow({ scroll: [-0.25, 0], turn: Math.PI / 2 }),
        ],
      },
    ],
    TINTS
  );

  it('holds every decal at its offset, unturned, at time 0', () => {
    expect(close(moveGlows(set!, 0))).toEqual([0.25, 0.5, 1, 0, 0, 0, 1, 0]);
  });

  it('slides each axis by its rate, wrapped into one repeat, and turns by its turn rate', () => {
    expect(close(moveGlows(set!, 5))).toEqual([0.25, 0.25, 1, 0, 0.75, 0, 0, 1]);
  });

  it('writes into the same array every time', () => {
    expect(moveGlows(set!, 1)).toBe(moveGlows(set!, 2));
  });
});

describe('slidPlace', () => {
  it('reads the glow map where the game does: still, at the moving place, or mirrored about it', () => {
    expect(slidPlace(0.3, 0, 0.9)).toBe(0.3);
    expect(slidPlace(0.3, 1, 0.9)).toBeCloseTo(0.9, 6);
    expect(slidPlace(0.3, -1, 0.9)).toBeCloseTo(-0.3, 6);
  });

  it('ignores the offset on an axis that does not scroll, as the game does', () => {
    const [set] = packGlows(
      [{ maps: ['mask', 'glow'], items: [glow({ offset: [0.4, 0.6] })] }],
      TINTS
    );
    const moved = moveGlows(set!, 3);
    expect([...set!.looks.slice(2, 4)]).toEqual([0, 0]);
    expect(slidPlace(0.3, set!.looks[2]!, moved[0]!)).toBe(0.3);
    expect(slidPlace(0.7, set!.looks[3]!, moved[1]!)).toBe(0.7);
  });
});
