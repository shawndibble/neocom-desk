import { describe, expect, it } from 'vitest';
import { fuelCheck } from './fuelCheck';

describe('fuelCheck', () => {
  it('fits in the bay', () => {
    expect(fuelCheck({ units: 1000, unitM3: 0.15, bayM3: 1000, onHand: 1000 })).toEqual({
      needM3: 150,
      bayFits: true,
      overflowM3: 0,
      short: 0,
    });
  });

  it('reports the overflow when the bay is too small', () => {
    const result = fuelCheck({ units: 4000, unitM3: 0.1, bayM3: 300, onHand: 0 });
    expect(result.bayFits).toBe(false);
    expect(result.overflowM3).toBeCloseTo(100);
  });

  it('treats an exact fit as fitting', () => {
    expect(fuelCheck({ units: 1000, unitM3: 0.4, bayM3: 400, onHand: 0 }).bayFits).toBe(true);
  });

  it('leaves the bay verdict unknown when the bay size is unknown', () => {
    expect(fuelCheck({ units: 10, unitM3: 0.15, bayM3: null, onHand: 10 })).toMatchObject({
      needM3: 1.5,
      bayFits: null,
      overflowM3: 0,
    });
  });

  it('leaves the bay verdict unknown when the unit volume is unknown', () => {
    expect(fuelCheck({ units: 10, unitM3: null, bayM3: 100, onHand: 10 })).toMatchObject({
      needM3: null,
      bayFits: null,
    });
  });

  it('reports no shortfall when stock covers the trip', () => {
    expect(fuelCheck({ units: 100, unitM3: 1, bayM3: null, onHand: 250 }).short).toBe(0);
  });

  it('reports the shortfall when stock covers part of the trip', () => {
    expect(fuelCheck({ units: 18400, unitM3: 1, bayM3: null, onHand: 12200 }).short).toBe(6200);
  });

  it('reports the full trip as short when nothing is on hand', () => {
    expect(fuelCheck({ units: 100, unitM3: 1, bayM3: null, onHand: 0 }).short).toBe(100);
  });

  it('leaves the shortfall unknown when assets are unreadable', () => {
    expect(fuelCheck({ units: 100, unitM3: 1, bayM3: null, onHand: null }).short).toBeNull();
  });
});
