import { afterEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { formatOpStart } from './opText';

const originalZone = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalZone;
});

const now = Date.UTC(2026, 11, 1);

describe('formatOpStart', () => {
  it('shows EVE time alongside local, led by the chosen one', () => {
    process.env.TZ = 'Etc/GMT+5';
    const ms = Date.UTC(2026, 11, 13, 20, 0);
    const local = formatOpStart(ms, undefined, i18n.t, now);
    expect(local).toMatch(/13.*3:00.*\(20:00 EVE\)$/);
    expect(formatOpStart(ms, 'UTC', i18n.t, now)).toMatch(/13.*20:00 EVE \(.*3:00.*local\)$/);
  });

  it('repeats the date when the two zones are on different days', () => {
    process.env.TZ = 'Etc/GMT+5';
    const text = formatOpStart(Date.UTC(2026, 11, 14, 2, 0), undefined, i18n.t, now);
    expect(text).toMatch(/13.*\(.*14.*02:00 EVE\)$/);
  });

  it('adds the year only when it is not this year', () => {
    process.env.TZ = 'UTC';
    expect(formatOpStart(Date.UTC(2026, 11, 13), undefined, i18n.t, now)).not.toContain('2026');
    expect(formatOpStart(Date.UTC(2027, 0, 3), undefined, i18n.t, now)).toContain('2027');
  });
});
