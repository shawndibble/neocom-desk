import { describe, expect, it } from 'vitest';
import {
  STATIONS_FOLD_AFTER,
  serviceCounts,
  stationsFoldedAtFirst,
  stationsOffering,
} from './stationServices';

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
    expect(serviceCounts(stations, ORDER)).toEqual([
      { service: 'clone', count: 1 },
      { service: 'repair', count: 1 },
      { service: 'fitting', count: 3 },
      { service: 'insurance', count: 1 },
    ]);
  });

  it('is empty for a system without stations', () => {
    expect(serviceCounts([], ORDER)).toEqual([]);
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

describe('stationsFoldedAtFirst', () => {
  it('opens a short list and folds a long one', () => {
    expect(stationsFoldedAtFirst(STATIONS_FOLD_AFTER)).toBe(false);
    expect(stationsFoldedAtFirst(STATIONS_FOLD_AFTER + 1)).toBe(true);
  });
});
