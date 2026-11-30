import { describe, expect, it } from 'vitest';
import { squarify, type TreemapBox } from './treemap';

const RECT = { x: 0, y: 0, w: 600, h: 200 };

const area = (r: TreemapBox) => r.w * r.h;

const overlaps = (a: TreemapBox, b: TreemapBox) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-6;

const aspect = (r: TreemapBox) => Math.max(r.w / r.h, r.h / r.w);

const STATIONS = [
  { key: 'efa', value: 4.2 },
  { key: 'amarr', value: 2.6 },
  { key: 'jita', value: 1.5 },
  { key: 'stain', value: 0.8 },
  { key: 'kador', value: 0.3 },
  { key: 'other', value: 0.2 },
];

describe('squarify', () => {
  it('returns nothing for no items or no positive value', () => {
    expect(squarify([], RECT)).toEqual([]);
    expect(squarify([{ key: 'a', value: 0 }], RECT)).toEqual([]);
  });

  it('gives a single item the whole rect', () => {
    expect(squarify([{ key: 'a', value: 5 }], { x: 10, y: 20, w: 30, h: 40 })).toEqual([
      { key: 'a', x: 10, y: 20, w: 30, h: 40 },
    ]);
  });

  it('drops zero and negative values', () => {
    const out = squarify(
      [
        { key: 'a', value: 3 },
        { key: 'zero', value: 0 },
        { key: 'b', value: 1 },
        { key: 'neg', value: -2 },
      ],
      RECT
    );
    expect(out.map((r) => r.key)).toEqual(['a', 'b']);
  });

  it('sizes each rect in proportion to its value and tiles the area exactly', () => {
    const out = squarify(STATIONS, RECT);
    const total = STATIONS.reduce((sum, item) => sum + item.value, 0);
    expect(out.map((r) => r.key)).toEqual(STATIONS.map((item) => item.key));
    out.forEach((r, i) => {
      expect(area(r)).toBeCloseTo((STATIONS[i]!.value / total) * area(RECT), 6);
    });
    expect(out.reduce((sum, r) => sum + area(r), 0)).toBeCloseTo(area(RECT), 6);
  });

  it('keeps every rect inside the bounds without overlap', () => {
    const out = squarify(STATIONS, { x: 5, y: 7, w: 300, h: 112 });
    for (const r of out) {
      expect(r.x).toBeGreaterThanOrEqual(5 - 1e-9);
      expect(r.y).toBeGreaterThanOrEqual(7 - 1e-9);
      expect(r.x + r.w).toBeLessThanOrEqual(305 + 1e-9);
      expect(r.y + r.h).toBeLessThanOrEqual(119 + 1e-9);
    }
    out.forEach((a, i) => out.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
  });

  it('keeps aspect ratios near square for equal values', () => {
    const items = Array.from({ length: 9 }, (_, i) => ({ key: String(i), value: 1 }));
    const out = squarify(items, { x: 0, y: 0, w: 300, h: 300 });
    for (const r of out) expect(aspect(r)).toBeLessThan(1.5);
  });

  it('beats slicing on aspect ratio for a skewed set', () => {
    const out = squarify(STATIONS, RECT);
    const worst = Math.max(...out.map(aspect));
    expect(worst).toBeLessThan(4);
  });

  it('sorts unsorted input biggest first', () => {
    const out = squarify(
      [
        { key: 'small', value: 1 },
        { key: 'big', value: 9 },
      ],
      RECT
    );
    expect(out.map((r) => r.key)).toEqual(['big', 'small']);
  });
});
