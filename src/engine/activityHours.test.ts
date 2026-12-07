import { describe, expect, it } from 'vitest';
import { hoursInRange, peakHour, rotateHours, shareInHours } from './activityHours';

const utc = Array.from({ length: 24 }, (_, h) => h);

describe('rotateHours', () => {
  it('leaves UTC alone', () => {
    expect(rotateHours(utc, 0)).toEqual({ counts: utc, startMinute: 0 });
  });

  it('puts UTC hour 6 at local 0 in Central time (UTC-6)', () => {
    const { counts, startMinute } = rotateHours(utc, -360);
    expect(counts[0]).toBe(6);
    expect(counts[18]).toBe(0);
    expect(counts[17]).toBe(23);
    expect(startMinute).toBe(0);
  });

  it('shifts by the whole hours and keeps the half hour in India (UTC+5:30)', () => {
    const { counts, startMinute } = rotateHours(utc, 330);
    expect(counts[5]).toBe(0);
    expect(counts[6]).toBe(1);
    expect(startMinute).toBe(30);
  });

  it('handles a negative half hour (UTC-3:30)', () => {
    const { counts, startMinute } = rotateHours(utc, -210);
    expect(counts[0]).toBe(4);
    expect(startMinute).toBe(30);
  });
});

describe('hoursInRange', () => {
  it('lists the hours from start up to end', () => {
    expect([...hoursInRange({ start: 19, end: 23 })]).toEqual([19, 20, 21, 22]);
  });

  it('wraps past midnight', () => {
    expect([...hoursInRange({ start: 22, end: 2 })]).toEqual([22, 23, 0, 1]);
  });
});

describe('shareInHours', () => {
  it('rounds the share of kills inside the hours', () => {
    const counts = Array<number>(24).fill(0);
    counts[22] = 1;
    counts[3] = 2;
    expect(shareInHours(counts, hoursInRange({ start: 22, end: 2 }))).toEqual({
      inRange: 1,
      total: 3,
      share: 33,
    });
  });

  it('is zero with no kills', () => {
    expect(shareInHours(Array<number>(24).fill(0), new Set([1]))).toEqual({
      inRange: 0,
      total: 0,
      share: 0,
    });
  });
});

describe('peakHour', () => {
  it('finds the busiest bin', () => {
    expect(peakHour(utc)).toBe(23);
  });
});
