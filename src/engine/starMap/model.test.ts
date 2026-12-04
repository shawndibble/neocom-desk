import { describe, expect, it } from 'vitest';
import { LONG_EDGE, buildStarMapModel, onMapSystemId } from './model';

const starMap = {
  size: 10_000,
  systems: [1, 0, 0, 20, 2, 100, 0, 20, 3, 100, 100, 21, 4, 2000, 0, 30, 5, 2100, 0, 31],
  constellations: { 20: 'Kimotoro', 21: 'Okomon', 30: 'Far', 31: 'Farther' },
  regions: { 10: 'The Forge', 11: 'Lonetrek', 12: 'Unused' },
};
const systems = [
  { id: 1, name: 'Jita', security: 0.9, regionId: 10 },
  { id: 2, name: 'Perimeter', security: 0.9, regionId: 10 },
  { id: 3, name: 'Urlen', security: 0.9, regionId: 11 },
  { id: 4, name: 'Far', security: -0.2, regionId: 11 },
  { id: 5, name: 'Farther', security: -0.2, regionId: 11 },
  { id: 6, name: 'J-space', security: -1, regionId: 12 },
];
const jumps = { 1: [2, 3, 4], 2: [1], 3: [1], 4: [1, 5], 5: [4], 6: [] };
const model = buildStarMapModel(starMap, systems, jumps);

describe('buildStarMapModel', () => {
  it('joins the layout to names, security and region, skipping undrawn systems', () => {
    expect(model.systems.map((s) => s.name)).toEqual([
      'Jita',
      'Perimeter',
      'Urlen',
      'Far',
      'Farther',
    ]);
    expect(model.byId.get(3)).toMatchObject({ x: 100, y: 100, constellationId: 21, regionId: 11 });
    expect(model.byId.has(6)).toBe(false);
    expect(model.indexOf.get(3)).toBe(2);
  });

  it('keeps each gate link once and sorts it into its strength', () => {
    const kinds = Object.fromEntries(model.edges.map((e) => [`${e.a.id}-${e.b.id}`, e.kind]));
    expect(kinds).toEqual({ '1-2': 'inner', '1-3': 'region', '1-4': 'long', '4-5': 'cross' });
    expect(LONG_EDGE).toBeLessThan(2000);
  });

  it('lists neighbours both ways', () => {
    expect(model.neighbours.get(1)).toEqual([2, 3, 4]);
    expect(model.neighbours.get(5)).toEqual([4]);
  });

  it('centres each drawn region on its systems, and keeps every region name', () => {
    expect(model.regions).toEqual([
      { id: 10, name: 'The Forge', x: 50, y: 0 },
      { id: 11, name: 'Lonetrek', x: 1400, y: 100 / 3 },
    ]);
    expect(model.regionName(12)).toBe('Unused');
    expect(model.constellationName(21)).toBe('Okomon');
  });
});

describe('onMapSystemId', () => {
  it('keeps a system the map draws', () => {
    expect(onMapSystemId(model, 1)).toBe(1);
  });

  it('drops a system off the map, such as J-space or Thera, and an unknown one', () => {
    expect(onMapSystemId(model, 6)).toBeNull();
    expect(onMapSystemId(model, 31000005)).toBeNull();
    expect(onMapSystemId(model, null)).toBeNull();
  });
});
