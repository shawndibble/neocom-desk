import { describe, expect, it } from 'vitest';
import { packPlanes, PLANE_FLOATS, scrolled } from './planes';

const plane = (
  over: Partial<Record<'at' | 'turn' | 'size', number[]>> = {},
  cell = 0,
  tint = 0
) => [
  ...(over.at ?? [0, 0, 0]),
  ...(over.turn ?? [0, 0, 0, 1]),
  ...(over.size ?? [1, 1]),
  1,
  2,
  3,
  4,
  5,
  6,
  7,
  8,
  9,
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  cell,
  tint,
];

const HALF = Math.SQRT1_2;

describe('packPlanes', () => {
  it('writes an unturned plane as its size along x and y, facing z, at its position', () => {
    const { data, runs } = packPlanes(
      [{ items: [plane({ at: [1, 2, 3], size: [4, 5] })] }],
      [[0.25, 0.5, 0.75]]
    );
    expect(runs).toEqual([{ first: 0, count: 1 }]);
    expect(data).toHaveLength(PLANE_FLOATS);
    expect([...data.slice(0, 12)]).toEqual([4, 0, 0, 1, 0, 5, 0, 2, 0, 0, 1, 3]);
  });

  it('turns the plane by its quaternion: a quarter turn about y faces it along x', () => {
    const { data } = packPlanes(
      [{ items: [plane({ turn: [0, HALF, 0, HALF], size: [2, 3] })] }],
      [[1, 1, 1]]
    );
    const rows = [...data.slice(0, 12)].map((value) => Math.round(value * 1000) / 1000 || 0);
    expect(rows).toEqual([0, 0, 1, 0, 0, 3, 0, 0, -2, 0, 0, 0]);
  });

  it('gives a plane the colour its tint names, its mask cell, and its texture numbers', () => {
    const { data } = packPlanes(
      [{ items: [plane({}, 6, 1)] }],
      [
        [1, 1, 1],
        [0.25, 0.5, 0.75],
      ]
    );
    expect([...data.slice(12, 16)]).toEqual([0.25, 0.5, 0.75, 6]);
    expect([...data.slice(16, 32)]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
    ]);
  });

  it('is black for a plane whose tint the faction does not list', () => {
    const { data } = packPlanes([{ items: [plane({}, 0, 3)] }], [[1, 1, 1]]);
    expect([...data.slice(12, 15)]).toEqual([0, 0, 0]);
  });

  it('lays the sets end to end and says where each starts', () => {
    const { data, runs } = packPlanes(
      [{ items: [plane(), plane()] }, { items: [plane({ at: [9, 0, 0] })] }],
      [[1, 1, 1]]
    );
    expect(runs).toEqual([
      { first: 0, count: 2 },
      { first: 2, count: 1 },
    ]);
    expect(data).toHaveLength(3 * PLANE_FLOATS);
    expect(data[2 * PLANE_FLOATS + 3]).toBe(9);
  });

  it('is empty without sets', () => {
    expect(packPlanes([], [])).toEqual({
      data: new Float32Array(0),
      runs: [],
      rates: new Float32Array(0),
    });
  });

  it('keeps how fast each plane scrolls its two layers', () => {
    const { rates } = packPlanes([{ items: [plane()] }, { items: [plane()] }], []);
    expect([...rates]).toEqual([9, 10, 13, 14, 9, 10, 13, 14]);
  });
});

describe('scrolled', () => {
  it('keeps only the part of a turn each scroll has reached, in the array it is given', () => {
    const out = new Float32Array(3);
    expect(scrolled(out, Float32Array.of(0.25, -0.5, 0), 5)).toBe(out);
    expect([...out]).toEqual([0.25, -0.5, 0]);
  });

  it('stays exact after hours, where a single float of time would not', () => {
    const [value] = scrolled(new Float32Array(1), Float32Array.of(0.5), 360000.5);
    expect(value).toBeCloseTo(0.25, 6);
  });
});
