import { describe, expect, it } from 'vitest';
import type { StationServicesData } from '@/sde/marketTypes';
import { decodeStations, NEAREST_LIMIT, rankNearest, stationsWithService } from './nearest';

const jumps = new Map([
  [1, 0],
  [2, 3],
  [3, 3],
  [4, 1],
  [5, 7],
  [6, 2],
  [7, 9],
]);

describe('rankNearest', () => {
  it('ranks by jumps and drops places the Jump Basis cannot reach', () => {
    const ranked = rankNearest(jumps, [
      { systemId: 5, name: 'Echo' },
      { systemId: 4, name: 'Delta' },
      { systemId: 99, name: 'Unreachable' },
      { systemId: 1, name: 'Alpha' },
    ]);
    expect(ranked.map((p) => [p.name, p.jumps])).toEqual([
      ['Alpha', 0],
      ['Delta', 1],
      ['Echo', 7],
    ]);
  });

  it('breaks a tie on jumps by system name, then by detail', () => {
    const ranked = rankNearest(jumps, [
      { systemId: 3, name: 'Charlie', detail: 'B station' },
      { systemId: 2, name: 'Bravo', detail: 'Z station' },
      { systemId: 3, name: 'Charlie', detail: 'A station', group: 30 },
    ]);
    expect(ranked.map((p) => `${p.name} ${p.detail}`)).toEqual([
      'Bravo Z station',
      'Charlie A station',
      'Charlie B station',
    ]);
  });

  it('keeps one place per system unless a group says otherwise', () => {
    const ranked = rankNearest(jumps, [
      { systemId: 2, name: 'Bravo', detail: 'Moon 2' },
      { systemId: 2, name: 'Bravo', detail: 'Moon 1' },
    ]);
    expect(ranked).toEqual([{ systemId: 2, name: 'Bravo', detail: 'Moon 1', jumps: 3 }]);
  });

  it('carries a candidate ref through to its place', () => {
    const ranked = rankNearest(jumps, [
      { systemId: 2, name: 'Bravo', detail: 'Agent A', group: 11, ref: 11 },
      { systemId: 2, name: 'Bravo', detail: 'Agent B', group: 12, ref: 12 },
    ]);
    expect(ranked.map((p) => p.ref)).toEqual([11, 12]);
  });

  it('keeps the nearest place of each group', () => {
    const ranked = rankNearest(jumps, [
      { systemId: 5, name: 'Echo', group: 100 },
      { systemId: 6, name: 'Foxtrot', group: 100 },
      { systemId: 7, name: 'Golf', group: 200 },
    ]);
    expect(ranked.map((p) => p.name)).toEqual(['Foxtrot', 'Golf']);
  });

  it(`returns at most ${NEAREST_LIMIT} by default`, () => {
    const many = [...jumps.keys()].map((systemId) => ({ systemId, name: `S${systemId}` }));
    expect(rankNearest(jumps, many)).toHaveLength(NEAREST_LIMIT);
    expect(rankNearest(jumps, many, 2).map((p) => p.name)).toEqual(['S1', 'S4']);
  });
});

describe('stationsWithService', () => {
  const data: StationServicesData = {
    services: ['clone', 'repair', 'fitting', 'reprocessing', 'insurance'],
    stations: [
      60003760, 30000142, 0b11111, 60000004, 30002780, 0b01000, 60000007, 30002779, 0b00011,
    ],
  };

  it('reads each station mask by the bit order the file names', () => {
    expect(stationsWithService(data, 'clone')).toEqual([
      { stationId: 60003760, systemId: 30000142 },
      { stationId: 60000007, systemId: 30002779 },
    ]);
    expect(stationsWithService(data, 'reprocessing').map((s) => s.stationId)).toEqual([
      60003760, 60000004,
    ]);
  });

  it('follows the file when it orders services differently', () => {
    const swapped: StationServicesData = { services: ['repair', 'clone'], stations: [1, 2, 0b10] };
    expect(stationsWithService(swapped, 'clone')).toEqual([{ stationId: 1, systemId: 2 }]);
    expect(stationsWithService(swapped, 'repair')).toEqual([]);
  });

  it('finds nothing for a service the file does not list', () => {
    expect(stationsWithService({ services: ['clone'], stations: [1, 2, 1] }, 'insurance')).toEqual(
      []
    );
  });
});

describe('decodeStations', () => {
  it('reads the packed station, system, service-mask triples', () => {
    expect(decodeStations({ services: ['clone'], stations: [1, 2, 1, 3, 4, 0] })).toEqual([
      { stationId: 1, systemId: 2, mask: 1 },
      { stationId: 3, systemId: 4, mask: 0 },
    ]);
  });
});
