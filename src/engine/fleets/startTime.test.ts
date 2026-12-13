import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '../../lib/age';
import { startInPast } from './startTime';

describe('startInPast', () => {
  const now = 100 * MINUTE_MS + 30_000;

  it('refuses a minute already gone, not the current one', () => {
    expect(startInPast(99 * MINUTE_MS, now)).toBe(true);
    expect(startInPast(100 * MINUTE_MS, now)).toBe(false);
    expect(startInPast(101 * MINUTE_MS, now)).toBe(false);
  });

  it('lets an edit keep the start it already had', () => {
    expect(startInPast(MINUTE_MS, now, MINUTE_MS)).toBe(false);
    expect(startInPast(2 * MINUTE_MS, now, MINUTE_MS)).toBe(true);
  });
});
