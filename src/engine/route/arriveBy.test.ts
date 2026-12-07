import { describe, expect, it } from 'vitest';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { arriveBy, nextEveOccurrence } from './arriveBy';
import { jumpWayFacts, type JumpHop } from './jumpLegs';

const drive = { fuelPerLy: 100, distanceFactor: 1 };
const hops: JumpHop[] = [
  { kind: 'jump', from: 1, to: 2, distanceLy: 2 },
  { kind: 'jump', from: 2, to: 3, distanceLy: 2 },
];
const NONE = { fatigueMinutes: 0, cooldownMinutes: 0 };
const NOW = Date.UTC(2026, 11, 7, 12, 0);

describe('arriveBy', () => {
  it('leaves at the target minus the trip when nothing slows it', () => {
    const trip = jumpWayFacts(hops, drive, NONE);
    const target = NOW + 3 * 60 * MINUTE_MS;
    const result = arriveBy(hops, drive, NONE, NOW, target);
    expect(result.leaveBy).toBe(target - Math.ceil(trip.arriveMinutes) * MINUTE_MS);
    expect(result.nowArrives).toBe(NOW + trip.arriveMinutes * MINUTE_MS);
    expect(result.nowMarginMinutes).toBeGreaterThan(0);
    expect(result.fatigueNow).toBe(trip.fatigueMinutes);
    expect(result.fatigueAtLeaveBy).not.toBeNull();
    expect(result.fatigueAtLeaveBy as number).toBeLessThanOrEqual(result.fatigueNow);
  });

  it('counts a running jump timer against leaving now', () => {
    const start = { fatigueMinutes: 60, cooldownMinutes: 20 };
    const trip = jumpWayFacts(hops, drive, start);
    const target = NOW + Math.ceil(trip.arriveMinutes) * MINUTE_MS;
    const result = arriveBy(hops, drive, start, NOW, target);
    expect(result.nowArrives).toBe(NOW + trip.arriveMinutes * MINUTE_MS);
    expect(result.leaveBy).toBeGreaterThanOrEqual(NOW + 19 * MINUTE_MS);
    expect(result.leaveBy).toBeLessThanOrEqual(NOW + 21 * MINUTE_MS);
  });

  it('waiting lowers the fatigue on arrival', () => {
    const start = { fatigueMinutes: 120, cooldownMinutes: 0 };
    const result = arriveBy(hops, drive, start, NOW, NOW + 600 * MINUTE_MS);
    expect(result.leaveBy).toBeGreaterThan(NOW);
    expect(result.fatigueAtLeaveBy as number).toBeLessThan(result.fatigueNow);
  });

  it('returns no leave-by and the lateness when even leaving now is late', () => {
    const start = { fatigueMinutes: 0, cooldownMinutes: 25 };
    const trip = jumpWayFacts(hops, drive, start);
    const result = arriveBy(hops, drive, start, NOW, NOW + 5 * MINUTE_MS);
    expect(result.leaveBy).toBeNull();
    expect(result.fatigueAtLeaveBy).toBeNull();
    expect(result.nowMarginMinutes).toBeCloseTo(5 - trip.arriveMinutes);
    expect(result.nowMarginMinutes).toBeLessThan(0);
  });

  it('keeps fatigue at the 5 h cap and the timer at 30 min', () => {
    const start = { fatigueMinutes: 290, cooldownMinutes: 0 };
    const far: JumpHop[] = [{ kind: 'jump', from: 1, to: 2, distanceLy: 9 }];
    const result = arriveBy(far, drive, start, NOW, NOW + 24 * 60 * MINUTE_MS);
    expect(result.fatigueNow).toBe(300);
    expect(result.leaveBy).not.toBeNull();
  });
});

describe('arriveBy at a mid-minute clock', () => {
  it('leaves on a whole minute', () => {
    const result = arriveBy(hops, drive, NONE, NOW + 30_000, NOW + 3 * 60 * MINUTE_MS);
    expect((result.leaveBy as number) % MINUTE_MS).toBe(0);
  });
});

describe('nextEveOccurrence', () => {
  it('is later today when the clock has not reached it', () => {
    expect(nextEveOccurrence(18, 20, NOW)).toBe(Date.UTC(2026, 11, 7, 18, 20));
  });

  it('rolls over to tomorrow once it has passed, across midnight UTC', () => {
    expect(nextEveOccurrence(11, 59, NOW)).toBe(Date.UTC(2026, 11, 8, 11, 59));
    expect(nextEveOccurrence(12, 0, NOW)).toBe(NOW + DAY_MS);
    const late = Date.UTC(2026, 11, 7, 23, 50);
    expect(nextEveOccurrence(0, 10, late)).toBe(Date.UTC(2026, 11, 8, 0, 10));
  });
});
