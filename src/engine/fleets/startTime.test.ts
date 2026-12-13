import { describe, expect, it } from 'vitest';
import { HOUR_MS, MINUTE_MS } from '../../lib/age';
import { startTooOld } from './startTime';

describe('startTooOld', () => {
  const now = 100 * HOUR_MS + 30_000;

  it('allows now and an op already under way', () => {
    expect(startTooOld(now, now)).toBe(false);
    expect(startTooOld(now - 3 * HOUR_MS, now)).toBe(false);
    expect(startTooOld(now + HOUR_MS, now)).toBe(false);
  });

  it('refuses a start more than a day ago', () => {
    expect(startTooOld(now - 24 * HOUR_MS - MINUTE_MS, now)).toBe(true);
  });

  it('lets an edit keep the start it already had', () => {
    expect(startTooOld(MINUTE_MS, now, MINUTE_MS)).toBe(false);
    expect(startTooOld(2 * MINUTE_MS, now, MINUTE_MS)).toBe(true);
  });
});
