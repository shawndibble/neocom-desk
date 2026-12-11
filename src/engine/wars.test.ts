import { HOUR_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import {
  openWarsOf,
  parseEsiWar,
  parseStoredWars,
  warsAgainst,
  warStatus,
  type StoredWar,
  type WarEntityIds,
} from './wars';

const NOW = Date.UTC(2026, 9, 21, 12);

function war(over: Partial<StoredWar> = {}): StoredWar {
  return {
    id: 1,
    declared: NOW - 48 * HOUR_MS,
    started: NOW - 24 * HOUR_MS,
    mutual: false,
    openForAllies: false,
    aggressor: { corporationId: 100, iskDestroyed: 5e6, shipsKilled: 2 },
    defender: { corporationId: 200, iskDestroyed: 1e6, shipsKilled: 1 },
    allies: [],
    ...over,
  };
}

const me: WarEntityIds = { corporationId: 200 };

describe('warStatus', () => {
  it('is pending before the war starts', () => {
    expect(warStatus(war({ started: NOW + 5 * HOUR_MS }), NOW)).toEqual({
      kind: 'pending',
      startsIn: 5 * HOUR_MS,
    });
  });

  it('is active once started with no end', () => {
    expect(warStatus(war(), NOW)).toEqual({ kind: 'active', endsIn: null });
  });

  it('is active until a future finish, and says when it ends', () => {
    expect(warStatus(war({ finished: NOW + 3 * HOUR_MS }), NOW)).toEqual({
      kind: 'active',
      endsIn: 3 * HOUR_MS,
    });
  });

  it('is over once finished', () => {
    expect(warStatus(war({ finished: NOW - 1 }), NOW)).toEqual({ kind: 'over' });
  });

  it('is pending with no known start when ESI gives no started time', () => {
    expect(warStatus(war({ started: undefined, declared: NOW - HOUR_MS }), NOW)).toEqual({
      kind: 'pending',
      startsIn: null,
    });
  });
});

describe('warsAgainst', () => {
  it('returns a war whose defender is my corporation', () => {
    const [hit] = warsAgainst([war()], [me], NOW);
    expect(hit?.war.id).toBe(1);
    expect(hit?.side).toBe('defender');
  });

  it('matches my alliance as the defender', () => {
    const wars = [war({ defender: { allianceId: 900, iskDestroyed: 0, shipsKilled: 0 } })];
    expect(warsAgainst(wars, [{ corporationId: 200, allianceId: 900 }], NOW)).toHaveLength(1);
  });

  it('matches an ally, which is always on the defender side', () => {
    const wars = [
      war({
        defender: { corporationId: 300, iskDestroyed: 0, shipsKilled: 0 },
        allies: [{ corporationId: 200 }],
      }),
    ];
    expect(warsAgainst(wars, [me], NOW)[0]?.side).toBe('ally');
  });

  it('ignores a war I declared: that is not a dec against me', () => {
    const wars = [war({ aggressor: { corporationId: 200, iskDestroyed: 0, shipsKilled: 0 } })];
    expect(warsAgainst(wars, [me], NOW)).toEqual([]);
  });

  it('ignores wars that are over', () => {
    expect(warsAgainst([war({ finished: NOW - HOUR_MS })], [me], NOW)).toEqual([]);
  });

  it('ignores wars about someone else', () => {
    expect(warsAgainst([war()], [{ corporationId: 999 }], NOW)).toEqual([]);
  });

  it('does not match when I have no ids yet', () => {
    expect(warsAgainst([war()], [{}], NOW)).toEqual([]);
  });

  it('puts the war already active before one still pending, then newest declared first', () => {
    const pending = war({ id: 2, started: NOW + HOUR_MS, declared: NOW - HOUR_MS });
    const old = war({ id: 3, declared: NOW - 100 * HOUR_MS });
    const recent = war({ id: 4, declared: NOW - 30 * HOUR_MS });
    expect(warsAgainst([pending, old, recent], [me], NOW).map((w) => w.war.id)).toEqual([4, 3, 2]);
  });

  it('ties a war to the account corporation it is against, the first party ahead', () => {
    const onOther = war({
      id: 5,
      defender: { corporationId: 201, iskDestroyed: 0, shipsKilled: 0 },
    });
    const onMine = war({ id: 6, declared: NOW - 100 * HOUR_MS });
    const hits = warsAgainst([onOther, onMine], [me, { corporationId: 201 }], NOW);
    expect(hits.map((h) => [h.war.id, h.against.corporationId])).toEqual([
      [6, 200],
      [5, 201],
    ]);
  });

  it('lists a war on an alliance two account corporations share once', () => {
    const wars = [war({ defender: { allianceId: 900, iskDestroyed: 0, shipsKilled: 0 } })];
    const hits = warsAgainst(
      wars,
      [
        { corporationId: 200, allianceId: 900 },
        { corporationId: 201, allianceId: 900 },
      ],
      NOW
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]?.against.corporationId).toBe(200);
  });

  it('still finds a war on another account corporation when the first one declared it', () => {
    const wars = [
      war({
        aggressor: { corporationId: 200, iskDestroyed: 0, shipsKilled: 0 },
        defender: { corporationId: 201, iskDestroyed: 0, shipsKilled: 0 },
      }),
    ];
    expect(warsAgainst(wars, [me, { corporationId: 201 }], NOW)[0]?.against.corporationId).toBe(
      201
    );
  });
});

describe('parseStoredWars', () => {
  it('reads a stored doc', () => {
    const doc = { updatedAt: NOW, wars: [war()] };
    expect(parseStoredWars(doc)).toEqual({ updatedAt: NOW, wars: [war()] });
  });

  it('is null for anything that is not the expected doc', () => {
    expect(parseStoredWars(undefined)).toBeNull();
    expect(parseStoredWars({ updatedAt: 'x', wars: [] })).toBeNull();
    expect(parseStoredWars({ updatedAt: NOW, wars: 'no' })).toBeNull();
  });

  it('drops a malformed row and keeps the rest', () => {
    const doc = { updatedAt: NOW, wars: [war(), { id: 'bad' }, null] };
    expect(parseStoredWars(doc)?.wars).toEqual([war()]);
  });
});

describe('parseEsiWar', () => {
  const esi = {
    id: 763512,
    declared: '2026-10-20T06:00:00Z',
    started: '2026-10-21T06:00:00Z',
    mutual: false,
    open_for_allies: true,
    aggressor: { alliance_id: 99, isk_destroyed: 1.5e9, ships_killed: 4 },
    defender: { corporation_id: 7, isk_destroyed: 2e8, ships_killed: 1 },
    allies: [{ corporation_id: 5 }, { alliance_id: 6 }],
  };

  it('maps ESI snake_case to a war, times to epoch ms', () => {
    expect(parseEsiWar(esi)).toEqual({
      id: 763512,
      declared: Date.UTC(2026, 9, 20, 6),
      started: Date.UTC(2026, 9, 21, 6),
      mutual: false,
      openForAllies: true,
      aggressor: { allianceId: 99, iskDestroyed: 1.5e9, shipsKilled: 4 },
      defender: { corporationId: 7, iskDestroyed: 2e8, shipsKilled: 1 },
      allies: [{ corporationId: 5 }, { allianceId: 6 }],
    });
  });

  it('keeps finished and treats missing allies as none', () => {
    const war = parseEsiWar({ ...esi, finished: '2026-10-25T06:00:00Z', allies: undefined });
    expect(war?.finished).toBe(Date.UTC(2026, 9, 25, 6));
    expect(war?.allies).toEqual([]);
  });

  it('is null for a body that is not a war', () => {
    expect(parseEsiWar(null)).toBeNull();
    expect(parseEsiWar({ id: 1 })).toBeNull();
    expect(parseEsiWar({ ...esi, declared: 'nope' })).toBeNull();
  });
});

describe('openWarsOf', () => {
  it('is null when the entity is in no open war', () => {
    expect(openWarsOf([war()], { corporationId: 999 }, NOW)).toBeNull();
    expect(openWarsOf([war({ finished: NOW - HOUR_MS })], me, NOW)).toBeNull();
  });

  it('counts a war the entity declared and names the defender and its allies', () => {
    const hit = openWarsOf([war({ allies: [{ allianceId: 300 }] })], { corporationId: 100 }, NOW);
    expect(hit).toEqual({
      active: 1,
      pending: 0,
      opponents: [{ corporationId: 200 }, { allianceId: 300 }],
    });
  });

  it('names the aggressor for a defender and for an ally', () => {
    const wars = [war({ allies: [{ corporationId: 400 }] })];
    expect(openWarsOf(wars, me, NOW)?.opponents).toEqual([{ corporationId: 100 }]);
    expect(openWarsOf(wars, { corporationId: 400 }, NOW)?.opponents).toEqual([
      { corporationId: 100 },
    ]);
  });

  it('matches a corporation through its alliance', () => {
    const wars = [war({ defender: { allianceId: 77, iskDestroyed: 0, shipsKilled: 0 } })];
    expect(openWarsOf(wars, { corporationId: 5, allianceId: 77 }, NOW)?.active).toBe(1);
  });

  it('lists an alliance once when one war names it with a corporation id too', () => {
    const wars = [
      war({ id: 1, aggressor: { allianceId: 300, iskDestroyed: 0, shipsKilled: 0 } }),
      war({
        id: 2,
        aggressor: { corporationId: 5, allianceId: 300, iskDestroyed: 0, shipsKilled: 0 },
      }),
    ];
    expect(openWarsOf(wars, me, NOW)?.opponents).toHaveLength(1);
  });

  it('splits active from pending and lists active opponents first, once each', () => {
    const wars = [
      war({ id: 1, started: NOW + HOUR_MS, aggressor: party(500) }),
      war({ id: 2, aggressor: party(600) }),
      war({ id: 3, declared: NOW - HOUR_MS, started: undefined, aggressor: party(600) }),
    ];
    expect(openWarsOf(wars, me, NOW)).toEqual({
      active: 1,
      pending: 2,
      opponents: [{ corporationId: 600 }, { corporationId: 500 }],
    });
  });
});

function party(corporationId: number) {
  return { corporationId, iskDestroyed: 0, shipsKilled: 0 };
}
