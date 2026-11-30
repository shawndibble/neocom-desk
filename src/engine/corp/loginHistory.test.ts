import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import {
  LOGIN_HISTORY_DAYS,
  loginKey,
  loginsToRecord,
  pooledLoginHistory,
  pruneBefore,
  summariseLogins,
  type CorpLoginRecord,
} from './loginHistory';

const NOW = Date.UTC(2026, 10, 29, 12);
const CORP = 98000001;

const member = (characterId: number, logonMs: number | null) => ({ characterId, logonMs });
const record = (characterId: number, logonMs: number, seenAt = NOW): CorpLoginRecord => ({
  corporationId: CORP,
  characterId,
  logonMs,
  seenAt,
});

describe('loginsToRecord', () => {
  it('records each member’s last logon once, skipping ones already held and ones with none', () => {
    const held = new Set([loginKey(record(1, NOW - HOUR_MS))]);
    const fresh = loginsToRecord(
      CORP,
      [
        member(1, NOW - HOUR_MS),
        member(2, NOW - 2 * HOUR_MS),
        member(2, NOW - 2 * HOUR_MS),
        member(3, null),
      ],
      NOW,
      held
    );
    expect(fresh).toEqual([record(2, NOW - 2 * HOUR_MS)]);
  });

  it('skips a logon already past the kept window', () => {
    const old = NOW - (LOGIN_HISTORY_DAYS + 1) * DAY_MS;
    expect(loginsToRecord(CORP, [member(1, old)], NOW, new Set())).toEqual([]);
  });
});

describe('pruneBefore', () => {
  it('keeps the last 30 days of logons', () => {
    expect(pruneBefore(NOW)).toBe(NOW - 30 * DAY_MS);
  });
});

describe('summariseLogins', () => {
  it('starts the history at the first read and counts only logons seen after it', () => {
    const start = NOW - 10 * DAY_MS;
    const history = summariseLogins(
      CORP,
      [
        record(1, start - DAY_MS, start),
        record(1, NOW - 5 * DAY_MS, NOW - 5 * DAY_MS),
        record(2, NOW - HOUR_MS),
      ],
      NOW
    );
    expect(history).toEqual({
      corporationId: CORP,
      since: start,
      logons: [NOW - 5 * DAY_MS, NOW - HOUR_MS],
    });
  });

  it('never reaches back further than the kept window', () => {
    const history = summariseLogins(CORP, [record(1, NOW - DAY_MS, NOW - 90 * DAY_MS)], NOW);
    expect(history?.since).toBe(NOW - 30 * DAY_MS);
  });

  it('has no history before anything is recorded', () => {
    expect(summariseLogins(CORP, [], NOW)).toBeNull();
  });
});

describe('pooledLoginHistory', () => {
  it('pools corporations from the latest start, so every one counts over the same days', () => {
    const pooled = pooledLoginHistory([
      { corporationId: 1, since: NOW - 20 * DAY_MS, logons: [NOW - 15 * DAY_MS, NOW - DAY_MS] },
      { corporationId: 2, since: NOW - 8 * DAY_MS, logons: [NOW - 2 * DAY_MS] },
    ]);
    expect(pooled).toEqual({ since: NOW - 8 * DAY_MS, logons: [NOW - DAY_MS, NOW - 2 * DAY_MS] });
  });

  it('is null with no corporation recorded', () => {
    expect(pooledLoginHistory([])).toBeNull();
  });
});
