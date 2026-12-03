import { describe, expect, it } from 'vitest';
import { buildStarMapModel } from './model';
import { REGION_FRAME, regionLayout, regionModel } from './regionLayout';

const GAP = 70;

function minDistance(pts: readonly { x: number; y: number }[]): number {
  let min = Infinity;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
  return min;
}

describe('regionLayout', () => {
  it('scales the region to the frame and leaves spaced systems where they are', () => {
    const { points, size } = regionLayout(
      [
        { x: 10, y: 10 },
        { x: 20, y: 10 },
        { x: 10, y: 15 },
      ],
      GAP
    );
    expect(size).toBeCloseTo(REGION_FRAME);
    expect(points[0]).toEqual({ x: 0, y: 0 });
    expect(points[1].x).toBeCloseTo(REGION_FRAME);
    expect(points[1].y).toBeCloseTo(0);
    expect(points[2].x).toBeCloseTo(0);
    expect(points[2].y).toBeCloseTo(REGION_FRAME / 2);
  });

  it('pushes crowded systems apart until no two are closer than the gap', () => {
    const crowd = Array.from({ length: 40 }, (_, i) => ({
      x: (i % 8) * 3 + (i > 30 ? 400 : 0),
      y: Math.floor(i / 8) * 2,
    }));
    const { points } = regionLayout(crowd, GAP);
    expect(minDistance(points)).toBeGreaterThanOrEqual(GAP * 0.99);
  });

  it('separates systems that share a position', () => {
    const { points } = regionLayout(
      [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 0 },
        { x: 100, y: 100 },
      ],
      GAP
    );
    expect(minDistance(points)).toBeGreaterThanOrEqual(GAP * 0.99);
  });

  it('keeps the left-to-right and top-to-bottom order of a crowded row', () => {
    const row = Array.from({ length: 6 }, (_, i) => ({ x: i, y: 0 }));
    const { points } = regionLayout([...row, { x: 3, y: 600 }], GAP);
    const xs = points.slice(0, 6).map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    expect(points[6].y).toBeGreaterThan(Math.max(...points.slice(0, 6).map((p) => p.y)));
  });

  it('gives the same layout every time and starts at the origin', () => {
    const crowd = Array.from({ length: 25 }, (_, i) => ({ x: (i * 7) % 11, y: (i * 5) % 13 }));
    const a = regionLayout(crowd, GAP);
    expect(regionLayout(crowd, GAP)).toEqual(a);
    expect(Math.min(...a.points.map((p) => p.x))).toBeCloseTo(0);
    expect(Math.min(...a.points.map((p) => p.y))).toBeCloseTo(0);
    expect(Math.max(...a.points.flatMap((p) => [p.x, p.y]))).toBeCloseTo(a.size);
  });
});

describe('regionModel', () => {
  const full = buildStarMapModel(
    {
      size: 10_000,
      systems: [1, 0, 0, 20, 2, 1, 0, 20, 3, 2, 0, 21, 4, 5000, 0, 30],
      constellations: { 20: 'Kimotoro', 21: 'Okomon', 30: 'Far' },
      regions: { 10: 'The Forge', 11: 'Lonetrek' },
    },
    [
      { id: 1, name: 'Jita', security: 0.9, regionId: 10 },
      { id: 2, name: 'Perimeter', security: 0.9, regionId: 10 },
      { id: 3, name: 'Urlen', security: 0.9, regionId: 10 },
      { id: 4, name: 'Sobaseki', security: 0.8, regionId: 11 },
    ],
    { 1: [2, 4], 2: [1, 3], 3: [2], 4: [1] }
  );
  const view = regionModel(full, 10);

  it('keeps only the region, with its own gates and spaced positions', () => {
    expect(view.systems.map((s) => s.name)).toEqual(['Jita', 'Perimeter', 'Urlen']);
    expect(view.byId.has(4)).toBe(false);
    expect(view.indexOf.get(3)).toBe(2);
    expect(view.neighbours.get(1)).toEqual([2]);
    expect(view.edges.map((e) => `${e.a.id}-${e.b.id}:${e.kind}`)).toEqual([
      '1-2:inner',
      '2-3:cross',
    ]);
    expect(minDistance(view.systems)).toBeGreaterThan(1);
    expect(view.edges[0].a).toBe(view.byId.get(1));
  });

  it('names the one region and keeps the names lookups', () => {
    expect(view.regions.map((r) => r.name)).toEqual(['The Forge']);
    expect(view.size).toBeGreaterThan(0);
    expect(view.regionView).toBe(true);
    expect(view.constellationName(21)).toBe('Okomon');
  });

  it('is built once per model and region', () => {
    expect(regionModel(full, 10)).toBe(view);
  });
});
