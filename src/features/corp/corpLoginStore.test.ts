import { afterEach, describe, expect, it } from 'vitest';
import { db } from '@/db';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { MemberActivity } from '@/engine/corp/members';
import { forgetCorpLoginsOutside, recordCorpLogins } from './corpLoginStore';

const NOW = Date.UTC(2026, 10, 29, 12);
const member = (characterId: number, logonMs: number): MemberActivity => ({
  characterId,
  logonMs,
  logoffMs: null,
  startMs: null,
  shipTypeId: null,
  locationId: null,
});

afterEach(async () => {
  await db.corpLogins.clear();
});

describe('recordCorpLogins', () => {
  it('adds a logon once however often the roster is read, and keeps when recording began', async () => {
    const first = NOW - 3 * DAY_MS;
    await recordCorpLogins(1, [member(10, first - HOUR_MS)], first);
    await recordCorpLogins(1, [member(10, NOW - HOUR_MS)], NOW - HOUR_MS);
    const history = await recordCorpLogins(1, [member(10, NOW - HOUR_MS)], NOW);
    expect(await db.corpLogins.count()).toBe(2);
    expect(history).toEqual({ corporationId: 1, since: first, logons: [NOW - HOUR_MS] });
  });

  it('drops logons older than 30 days on every read', async () => {
    await db.corpLogins.add({
      corporationId: 2,
      characterId: 10,
      logonMs: NOW - 31 * DAY_MS,
      seenAt: NOW - 31 * DAY_MS,
    });
    await recordCorpLogins(1, [member(11, NOW - HOUR_MS)], NOW);
    expect((await db.corpLogins.toArray()).map((row) => row.corporationId)).toEqual([1]);
  });
});

describe('forgetCorpLoginsOutside', () => {
  it('forgets corporations no Character on this device is in any more', async () => {
    await recordCorpLogins(1, [member(10, NOW - HOUR_MS)], NOW);
    await recordCorpLogins(2, [member(20, NOW - HOUR_MS)], NOW);
    await forgetCorpLoginsOutside(new Set([2]));
    expect((await db.corpLogins.toArray()).map((row) => row.corporationId)).toEqual([2]);
  });
});
