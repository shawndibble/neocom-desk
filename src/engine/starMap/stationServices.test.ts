import { describe, expect, it } from 'vitest';
import { serviceCounts, stationsOffering } from './stationServices';

const ORDER = ['clone', 'repair', 'fitting', 'reprocessing', 'insurance'] as const;

type Service = (typeof ORDER)[number];

const stations: { id: number; services: Service[] }[] = [
  { id: 1, services: ['repair', 'fitting'] },
  { id: 2, services: ['clone', 'fitting'] },
  { id: 3, services: [] },
  { id: 4, services: ['fitting', 'insurance'] },
];

describe('serviceCounts', () => {
  it('counts each service present, in the given order, leaving out absent ones', () => {
    expect([...serviceCounts(stations, ORDER)]).toEqual([
      ['clone', 1],
      ['repair', 1],
      ['fitting', 3],
      ['insurance', 1],
    ]);
  });

  it('is empty for a system without stations', () => {
    expect(serviceCounts([], ORDER).size).toBe(0);
  });
});

describe('stationsOffering', () => {
  it('keeps only stations with the service', () => {
    expect(stationsOffering(stations, 'fitting').map((s) => s.id)).toEqual([1, 2, 4]);
  });

  it('keeps every station when no service is picked', () => {
    expect(stationsOffering(stations, null)).toBe(stations);
  });
});
