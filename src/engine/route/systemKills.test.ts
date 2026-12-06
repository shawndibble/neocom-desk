import { describe, expect, it } from 'vitest';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';
import type { RecentKill } from './recentKills';
import { summarizeSystemKills, ZKILL_PAGE_LIMIT } from './systemKills';

const NOW = 100 * HOUR_MS;

function kill(id: number, agoMs: number, shipTypeId: number | null, value = 1): RecentKill {
  return {
    killmailId: id,
    time: NOW - agoMs,
    locationId: null,
    attackers: [],
    victim: { characterId: null, corporationId: null, allianceId: null, shipTypeId },
    value,
  };
}

describe('summarizeSystemKills', () => {
  it('counts ships and pods in the last day', () => {
    const summary = summarizeSystemKills(
      [
        kill(1, 5 * MINUTE_MS, 603),
        kill(2, 5 * MINUTE_MS, 670),
        kill(3, 2 * HOUR_MS, 603),
        kill(4, 3 * HOUR_MS, 33328),
      ],
      NOW
    );
    expect(summary.lastDay).toEqual({ ships: 2, pods: 2 });
  });

  it('buckets ship kills per hour, oldest first, current hour last', () => {
    const summary = summarizeSystemKills(
      [kill(1, 10 * MINUTE_MS, 603), kill(2, 30 * MINUTE_MS, 603), kill(3, 90 * MINUTE_MS, 603)],
      NOW
    );
    expect(summary.hourlyShips).toHaveLength(24);
    expect(summary.hourlyShips[23]).toBe(2);
    expect(summary.hourlyShips[22]).toBe(1);
  });

  it('leaves pods out of the hourly ship bars', () => {
    expect(summarizeSystemKills([kill(1, MINUTE_MS, 670)], NOW).hourlyShips[23]).toBe(0);
  });

  it('ignores kills older than a day', () => {
    const summary = summarizeSystemKills([kill(1, 25 * HOUR_MS, 603)], NOW);
    expect(summary.lastDay).toEqual({ ships: 0, pods: 0 });
  });

  it('lists the newest ships first, without pods, up to the limit', () => {
    const summary = summarizeSystemKills(
      [kill(1, 3 * HOUR_MS, 603, 5), kill(2, MINUTE_MS, 670), kill(3, HOUR_MS, 604, 9)],
      NOW,
      2
    );
    expect(summary.recent.map((row) => row.killmailId)).toEqual([3, 1]);
    expect(summary.recent[0]).toMatchObject({ shipTypeId: 604, value: 9, time: NOW - HOUR_MS });
  });

  it('counts a kill with no victim as a ship', () => {
    const orphan: RecentKill = {
      killmailId: 9,
      time: NOW - MINUTE_MS,
      locationId: null,
      attackers: [],
    };
    const summary = summarizeSystemKills([orphan], NOW);
    expect(summary.lastDay).toEqual({ ships: 1, pods: 0 });
    expect(summary.recent[0]).toMatchObject({ shipTypeId: null, value: null });
  });

  it('keeps a kill just inside the day and drops one at 24 hours or in the future', () => {
    const summary = summarizeSystemKills(
      [kill(1, 24 * HOUR_MS - 1, 603), kill(2, 24 * HOUR_MS, 603), kill(3, -MINUTE_MS, 603)],
      NOW
    );
    expect(summary.lastDay.ships).toBe(1);
    expect(summary.hourlyShips[0]).toBe(1);
  });

  it('flags a full page, where the day count may be short', () => {
    const full = Array.from({ length: ZKILL_PAGE_LIMIT }, (_, i) => kill(i, MINUTE_MS, 603));
    expect(summarizeSystemKills(full, NOW).capped).toBe(true);
    expect(summarizeSystemKills(full.slice(1), NOW).capped).toBe(false);
  });
});
