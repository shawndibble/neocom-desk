import { describe, expect, it } from 'vitest';
import {
  STAR_MAP_SIZE,
  bakeGatePositions,
  bakePlanets,
  bakeStarMap,
  bakeStargates,
  bakeStationServices,
  gatePositionProblems,
  mapJumpPairs,
  mapRegions,
  mapSystems,
  planetRadiiKm,
} from './bakeMap.mjs';

describe('CCP map tables', () => {
  it('reads systems ordered by id, with English names', () => {
    const out = mapSystems([
      {
        _key: 2,
        name: { en: 'B' },
        securityStatus: 0.5,
        regionID: 9,
        position: { x: 1, y: 2, z: 3 },
      },
      { _key: 1, name: { en: 'A' }, regionID: 9 },
    ]);
    expect(out.map((s) => s.id)).toEqual([1, 2]);
    expect(out[0]).toMatchObject({ name: 'A', security: 0, x: 0 });
    expect(out[1]).toMatchObject({ security: 0.5, regionId: 9, z: 3 });
  });

  it("keeps each system's constellation and its 2D map position", () => {
    const [sys] = mapSystems([
      {
        _key: 1,
        name: { en: 'A' },
        regionID: 9,
        constellationID: 7,
        position2D: { x: 4, y: 5 },
      },
    ]);
    expect(sys).toMatchObject({ constellationId: 7, position2D: { x: 4, y: 5 } });
    expect(mapSystems([{ _key: 2, name: { en: 'B' }, regionID: 9 }])[0].position2D).toBeNull();
  });

  it('reads regions ordered by id', () => {
    expect(
      mapRegions([
        { _key: 5, name: { en: 'E' } },
        { _key: 1, name: { en: 'A' } },
      ])
    ).toEqual([
      { id: 1, name: 'A' },
      { id: 5, name: 'E' },
    ]);
  });

  it('turns each stargate into a from/to pair', () => {
    expect(mapJumpPairs([{ solarSystemID: 1, destination: { solarSystemID: 2 } }])).toEqual([
      [1, 2],
    ]);
  });

  it('bakes gate positions in Mm, per system, by destination', () => {
    const gate = (from, to, x) => ({
      solarSystemID: from,
      destination: { solarSystemID: to },
      position: { x, y: -2e9, z: 0 },
    });
    expect(bakeGatePositions([gate(1, 9, 3e9), gate(1, 4, 1.5e9), gate(2, 1, 0)])).toEqual({
      1: [4, 1500, -2000, 0, 9, 3000, -2000, 0],
      2: [1, 0, -2000, 0],
    });
  });

  it('rounds planet radii to km and skips planets without one', () => {
    expect(
      planetRadiiKm([{ _key: 1, radius: 5_060_000 }, { _key: 2 }, { _key: 3, radius: 0 }])
    ).toEqual({
      1: 5060,
    });
  });

  describe('gatePositionProblems', () => {
    const jumps = { 1: [2], 2: [1] };
    const gates = { 1: [2, 0, 0, 0], 2: [1, 0, 0, 0] };
    it('flags a count outside the band', () => {
      expect(gatePositionProblems(gates, jumps, 1)[0]).toMatch(/gate count 2 outside/);
    });
    it('flags a missing Jita and a graph edge with no gate', () => {
      const problems = gatePositionProblems({ 1: [2, 0, 0, 0] }, jumps, 9);
      expect(problems).toContain('Jita has no gate positions');
      expect(problems).toContain('1 jump graph edges have no gate position');
    });
  });

  describe('bakeStarMap', () => {
    const sys = (id, x, y, constellationId, regionId = 10) => ({
      id,
      constellationId,
      regionId,
      position2D: x === null ? null : { x, y },
    });
    const out = bakeStarMap(
      [sys(3, 0, 0, 21), sys(1, 2e16, -1e16, 20), sys(2, null, null, 99, 11000001)],
      [
        { _key: 20, name: { en: 'Kimotoro' } },
        { _key: 21, name: { en: 'Okomon' } },
        { _key: 99, name: { en: 'A-C00001' } },
      ],
      [
        { id: 10, name: 'The Forge' },
        { id: 11000001, name: 'A-R00001' },
      ]
    );

    it('normalises position2D into one square world, y pointing down, ordered by id', () => {
      expect(out.size).toBe(STAR_MAP_SIZE);
      expect(out.systems).toEqual([1, STAR_MAP_SIZE, STAR_MAP_SIZE / 2, 20, 3, 0, 0, 21]);
    });

    it('names only the constellations it draws, and every region', () => {
      expect(out.constellations).toEqual({ 20: 'Kimotoro', 21: 'Okomon' });
      expect(out.regions).toEqual({ 10: 'The Forge', 11000001: 'A-R00001' });
    });
  });

  describe('bakeStationServices', () => {
    const services = [
      [5, 'Reprocessing Plant'],
      [10, 'Cloning'],
      [13, 'Repair Facilities'],
      [17, 'Fitting'],
      [21, 'Insurance'],
      [24, 'Jump Clone Facility'],
    ].map(([key, en]) => ({ _key: key, serviceName: { en } }));
    const operations = [
      { _key: 1, services: [10, 17, 24] },
      { _key: 2, services: [5, 13, 21] },
      { _key: 3, services: [24] },
    ];
    const stations = [
      { _key: 60000007, solarSystemID: 30000142, operationID: 2 },
      { _key: 60000004, solarSystemID: 30000001, operationID: 1 },
      { _key: 60000010, solarSystemID: 30000002, operationID: 3 },
    ];

    it('flattens station, system and a service bit mask, naming the bit order', () => {
      expect(bakeStationServices(stations, operations, services)).toEqual({
        services: ['clone', 'repair', 'fitting', 'reprocessing', 'insurance'],
        stations: [60000004, 30000001, 0b00101, 60000007, 30000142, 0b11010],
      });
    });

    it('throws when the SDE renames a service it needs', () => {
      expect(() => bakeStationServices(stations, operations, services.slice(1))).toThrow(
        /Reprocessing Plant/
      );
    });
  });
});

describe('bakeStargates', () => {
  it('flattens each gate id, destination system and km position under its system, by id', () => {
    const at = { x: -4067658424320, y: -710585180160, z: 1499 };
    const origin = { x: 0, y: 0, z: 0 };
    const gates = [
      {
        _key: 50001249,
        solarSystemID: 30000142,
        destination: { solarSystemID: 30000144 },
        position: origin,
      },
      {
        _key: 50001248,
        solarSystemID: 30000142,
        destination: { solarSystemID: 30000140 },
        position: at,
      },
      {
        _key: 50000802,
        solarSystemID: 30000140,
        destination: { solarSystemID: 30000142 },
        position: origin,
      },
    ];
    expect(bakeStargates(gates)).toEqual({
      30000140: [50000802, 30000142, 0, 0, 0],
      30000142: [50001248, 30000140, -4067658424, -710585180, 1, 50001249, 30000144, 0, 0, 0],
    });
  });
});

describe('bakePlanets', () => {
  it('flattens each planet id, type and celestial index under its system, by id', () => {
    const planets = [
      { _key: 40009078, solarSystemID: 30000142, typeID: 11, celestialIndex: 2 },
      { _key: 40009077, solarSystemID: 30000142, typeID: 2016, celestialIndex: 1 },
      { _key: 40000002, solarSystemID: 30000001, typeID: 11, celestialIndex: 1 },
    ];
    expect(bakePlanets(planets)).toEqual({
      30000001: [40000002, 11, 1],
      30000142: [40009077, 2016, 1, 40009078, 11, 2],
    });
  });
});
