import { describe, expect, it } from 'vitest';
import {
  HEAVY_INTERDICTION_CRUISER_GROUP_ID,
  INTERDICTOR_GROUP_ID,
  SMART_BOMB_GROUP_ID,
  capAttackers,
  classifyKillTags,
  groupVictimKills,
  hullClassKillCounts,
  summarizeRecentKills,
  type RecentKill,
  type ResolvedLocation,
} from './recentKills';

const SABRE = 22456;
const ONYX = 11995;
const LARGE_EMP_SMARTBOMB_II = 3995;
const HURRICANE = 24702;
const TORNADO = 4310;
const HEAVY_NEUTRON_BLASTER = 2921;
const CAPSULE = 670;
const ASTRAHUS = 35832;

const GROUPS = new Map<number, number>([
  [SABRE, INTERDICTOR_GROUP_ID],
  [ONYX, HEAVY_INTERDICTION_CRUISER_GROUP_ID],
  [LARGE_EMP_SMARTBOMB_II, SMART_BOMB_GROUP_ID],
  [HURRICANE, 26],
  [TORNADO, 1201],
  [HEAVY_NEUTRON_BLASTER, 74],
  [CAPSULE, 29],
  [ASTRAHUS, 1657],
]);
const groupOf = (typeId: number) => GROUPS.get(typeId);
const categoryOf = (groupId: number) => (groupId === 1657 ? 65 : 6);

const NOURVUKAIKEN = 30001376;
const TAMA = 30002813;
const OTHER_NEIGHBOUR = 30002812;
const NOURVUKAIKEN_GATE = 50014002;
const OFF_PATH_GATE = 50014003;
const STATION = 60012157;
const MOON = 40178880;

const LOCATIONS = new Map<number, ResolvedLocation>([
  [
    NOURVUKAIKEN_GATE,
    { kind: 'stargate', name: 'Stargate (Nourvukaiken)', destinationSystemId: NOURVUKAIKEN },
  ],
  [
    OFF_PATH_GATE,
    { kind: 'stargate', name: 'Stargate (Kedama)', destinationSystemId: OTHER_NEIGHBOUR },
  ],
  [STATION, { kind: 'station', name: 'Tama VII - Moon 9 - Republic Security Services' }],
]);

const NOW = Date.parse('2026-09-30T05:30:00Z');

function kill(
  id: number,
  time: string,
  locationId: number | null,
  attackers: RecentKill['attackers'] = [{ shipTypeId: HURRICANE, weaponTypeId: HURRICANE }]
): RecentKill {
  return { killmailId: id, time: Date.parse(time), locationId, attackers };
}

describe('classifyKillTags', () => {
  it('tags a bubble when an Interdictor or a Heavy Interdiction Cruiser is on the mail in nullsec', () => {
    expect(
      classifyKillTags(kill(1, '2026-09-30T05:00:00Z', null, [{ shipTypeId: SABRE }]), {
        groupOf,
        band: 'nullsec',
      })
    ).toEqual({ bubble: true, smartbomb: false });
    expect(
      classifyKillTags(kill(2, '2026-09-30T05:00:00Z', null, [{ shipTypeId: ONYX }]), {
        groupOf,
        band: 'nullsec',
      })
    ).toEqual({ bubble: true, smartbomb: false });
  });

  it('never tags a bubble outside nullsec, where they cannot be launched', () => {
    for (const band of ['highsec', 'lowsec'] as const) {
      expect(
        classifyKillTags(kill(1, '2026-09-30T05:00:00Z', null, [{ shipTypeId: SABRE }]), {
          groupOf,
          band,
        }).bubble
      ).toBe(false);
    }
  });

  it('tags a smartbomb from any attacker weapon in the Smart Bomb group, in any band', () => {
    const mail = kill(1, '2026-09-30T05:00:00Z', null, [
      { shipTypeId: HURRICANE, weaponTypeId: HEAVY_NEUTRON_BLASTER },
      { shipTypeId: TORNADO, weaponTypeId: LARGE_EMP_SMARTBOMB_II },
    ]);
    expect(classifyKillTags(mail, { groupOf, band: 'highsec' })).toEqual({
      bubble: false,
      smartbomb: true,
    });
  });

  it('tags nothing when no attacker type is known, or the band is unknown', () => {
    const mail = kill(1, '2026-09-30T05:00:00Z', null, [{ shipTypeId: 999_999 }, {}]);
    expect(classifyKillTags(mail, { groupOf, band: 'nullsec' })).toEqual({
      bubble: false,
      smartbomb: false,
    });
    const sabre = kill(2, '2026-09-30T05:00:00Z', null, [{ shipTypeId: SABRE }]);
    expect(classifyKillTags(sabre, { groupOf, band: null }).bubble).toBe(false);
  });
});

describe('summarizeRecentKills', () => {
  const context = {
    groupOf,
    categoryOf,
    band: 'nullsec' as const,
    locations: LOCATIONS,
    pathNeighbours: new Set([NOURVUKAIKEN, 30001375]),
    now: NOW,
  };

  it('counts the kills and dates the most recent in minutes before now', () => {
    const summary = summarizeRecentKills(
      [
        kill(1, '2026-09-30T04:40:00Z', NOURVUKAIKEN_GATE),
        kill(2, '2026-09-30T04:58:00Z', NOURVUKAIKEN_GATE),
      ],
      context
    );
    expect(summary.count).toBe(2);
    expect(summary.minutesSinceLast).toBe(32);
  });

  it('splits the victims into ship kills and pod kills, leaving out structures and unknowns', () => {
    const victim = (shipTypeId: number | null) => ({
      characterId: null,
      corporationId: null,
      allianceId: null,
      shipTypeId,
    });
    const summary = summarizeRecentKills(
      [
        { ...kill(1, '2026-09-30T05:00:00Z', null), victim: victim(HURRICANE) },
        { ...kill(2, '2026-09-30T05:01:00Z', null), victim: victim(CAPSULE) },
        { ...kill(3, '2026-09-30T05:02:00Z', null), victim: victim(null) },
        kill(4, '2026-09-30T05:03:00Z', null),
        { ...kill(5, '2026-09-30T05:04:00Z', null), victim: victim(ASTRAHUS) },
      ],
      context
    );
    expect(summary.count).toBe(5);
    expect(summary.ships).toBe(1);
    expect(summary.pods).toBe(1);
  });

  it('is empty, with no last kill, when nothing died', () => {
    expect(summarizeRecentKills([], context)).toEqual({
      count: 0,
      ships: 0,
      pods: 0,
      minutesSinceLast: null,
      bubble: false,
      smartbomb: false,
      locations: [],
      hulls: [],
    });
  });

  it('groups kills by location, busiest first, and marks gates on the path', () => {
    const summary = summarizeRecentKills(
      [
        kill(1, '2026-09-30T05:00:00Z', STATION),
        kill(2, '2026-09-30T04:40:00Z', NOURVUKAIKEN_GATE),
        kill(3, '2026-09-30T04:58:00Z', NOURVUKAIKEN_GATE, [
          { shipTypeId: TORNADO, weaponTypeId: LARGE_EMP_SMARTBOMB_II },
        ]),
        kill(4, '2026-09-30T05:10:00Z', OFF_PATH_GATE, [{ shipTypeId: SABRE }]),
        kill(5, '2026-09-30T04:50:00Z', NOURVUKAIKEN_GATE),
      ],
      context
    );

    expect(summary.locations).toEqual([
      {
        key: String(NOURVUKAIKEN_GATE),
        kind: 'stargate',
        name: 'Stargate (Nourvukaiken)',
        onPath: true,
        count: 3,
        minutesSinceLast: 32,
        kills: expect.any(Array),
        hulls: expect.any(Array),
        bubble: false,
        smartbomb: true,
      },
      {
        key: String(OFF_PATH_GATE),
        kind: 'stargate',
        name: 'Stargate (Kedama)',
        onPath: false,
        count: 1,
        minutesSinceLast: 20,
        kills: expect.any(Array),
        hulls: expect.any(Array),
        bubble: true,
        smartbomb: false,
      },
      {
        key: String(STATION),
        kind: 'station',
        name: 'Tama VII - Moon 9 - Republic Security Services',
        onPath: false,
        count: 1,
        minutesSinceLast: 30,
        kills: expect.any(Array),
        hulls: expect.any(Array),
        bubble: false,
        smartbomb: false,
      },
    ]);
    expect(summary).toMatchObject({ count: 5, bubble: true, smartbomb: true });
  });

  it('pools every location it cannot name into one unnamed group', () => {
    const summary = summarizeRecentKills(
      [kill(1, '2026-09-30T05:00:00Z', MOON), kill(2, '2026-09-30T05:05:00Z', null)],
      context
    );
    expect(summary.locations).toEqual([
      {
        key: 'other',
        kind: 'other',
        name: null,
        onPath: false,
        count: 2,
        minutesSinceLast: 25,
        kills: expect.any(Array),
        hulls: expect.any(Array),
        bubble: false,
        smartbomb: false,
      },
    ]);
  });

  it('never reads a kill stamped after now as negative minutes', () => {
    const summary = summarizeRecentKills([kill(1, '2026-09-30T05:31:00Z', null)], context);
    expect(summary.minutesSinceLast).toBe(0);
  });

  it('keeps the system in view: a system with no gate data still lists its kills', () => {
    const summary = summarizeRecentKills([kill(1, '2026-09-30T05:00:00Z', NOURVUKAIKEN_GATE)], {
      ...context,
      locations: new Map(),
    });
    expect(summary.locations).toEqual([expect.objectContaining({ kind: 'other', count: 1 })]);
  });

  it('marks a gate on the path only when it leads to the previous or next system', () => {
    const summary = summarizeRecentKills([kill(1, '2026-09-30T05:00:00Z', NOURVUKAIKEN_GATE)], {
      ...context,
      pathNeighbours: new Set([TAMA]),
    });
    expect(summary.locations[0].onPath).toBe(false);
  });
});

describe('hullClassKillCounts', () => {
  it('counts kills carrying a hull class, never attackers', () => {
    const kills = [
      kill(1, '2026-09-30T05:20:00Z', null, [
        { shipTypeId: TORNADO },
        { shipTypeId: TORNADO },
        { shipTypeId: SABRE },
      ]),
      kill(2, '2026-09-30T05:10:00Z', null, [{ shipTypeId: TORNADO }]),
      kill(3, '2026-09-30T05:00:00Z', null, [{ shipTypeId: HURRICANE }]),
    ];
    expect(hullClassKillCounts(kills, groupOf)).toEqual([
      { groupId: 1201, kills: 2 },
      { groupId: 26, kills: 1 },
      { groupId: INTERDICTOR_GROUP_ID, kills: 1 },
    ]);
  });

  it('skips attackers with no ship or no known group', () => {
    const kills = [
      kill(1, '2026-09-30T05:20:00Z', null, [{ weaponTypeId: HURRICANE }, { shipTypeId: 1 }]),
    ];
    expect(hullClassKillCounts(kills, groupOf)).toEqual([]);
  });
});

describe('capAttackers', () => {
  const crowd: RecentKill['attackers'][number][] = Array.from({ length: 30 }, (_, i) => ({
    shipTypeId: i,
    characterId: i + 1,
  }));

  it('shows everyone at or under the cap', () => {
    expect(capAttackers(crowd.slice(0, 5), 10)).toEqual({ shown: crowd.slice(0, 5), more: 0 });
  });

  it('keeps the final blow in the shown list and counts the rest', () => {
    const list = crowd.map((a, i) => (i === 25 ? { ...a, finalBlow: true } : a));
    const { shown, more } = capAttackers(list, 10);
    expect(shown).toHaveLength(10);
    expect(shown.some((a) => a.finalBlow)).toBe(true);
    expect(more).toBe(20);
  });
});

describe('summarizeRecentKills kill lists', () => {
  it("keeps each location's kills newest first with their own tags", () => {
    const summary = summarizeRecentKills(
      [
        kill(1, '2026-09-30T05:00:00Z', NOURVUKAIKEN_GATE, [{ shipTypeId: HURRICANE }]),
        kill(2, '2026-09-30T05:25:00Z', NOURVUKAIKEN_GATE, [
          { shipTypeId: TORNADO, weaponTypeId: LARGE_EMP_SMARTBOMB_II },
        ]),
        kill(3, '2026-09-30T05:10:00Z', MOON),
      ],
      {
        groupOf,
        categoryOf,
        band: 'nullsec',
        locations: LOCATIONS,
        pathNeighbours: new Set([NOURVUKAIKEN]),
        now: NOW,
      }
    );
    const gate = summary.locations.find((l) => l.key === String(NOURVUKAIKEN_GATE));
    expect(gate?.kills.map((k) => k.killmailId)).toEqual([2, 1]);
    expect(gate?.kills.map((k) => k.smartbomb)).toEqual([true, false]);
    expect(gate?.hulls).toEqual([
      { groupId: 26, kills: 1 },
      { groupId: 1201, kills: 1 },
    ]);
    expect(summary.locations.find((l) => l.key === 'other')?.kills).toHaveLength(1);
  });
});

describe('groupVictimKills', () => {
  const view = (id: number, time: string, pilot: number | null, shipTypeId = HURRICANE) => ({
    ...kill(id, time, null),
    victim:
      pilot === null
        ? undefined
        : { characterId: pilot, corporationId: null, allianceId: null, shipTypeId },
    bubble: false,
    smartbomb: false,
  });

  it("puts a pilot's ship and the pod that followed it in one group, ship first", () => {
    const groups = groupVictimKills([
      view(2, '2026-09-30T05:26:00Z', 7, CAPSULE),
      view(1, '2026-09-30T05:20:00Z', 7),
      view(3, '2026-09-30T05:10:00Z', 8),
    ]);
    expect(groups.map((group) => group.map((k) => k.killmailId))).toEqual([[1, 2], [3]]);
  });

  it('gives a pod to the ship lost just before it, never to a later one', () => {
    const groups = groupVictimKills([
      view(3, '2026-09-30T05:22:00Z', 7),
      view(2, '2026-09-30T05:20:30Z', 7, CAPSULE),
      view(1, '2026-09-30T05:20:00Z', 7),
    ]);
    expect(groups.map((group) => group.map((k) => k.killmailId))).toEqual([[3], [1, 2]]);
  });

  it('never merges two ship losses, however close', () => {
    const groups = groupVictimKills([
      view(2, '2026-09-30T05:20:30Z', 7),
      view(1, '2026-09-30T05:20:00Z', 7),
    ]);
    expect(groups).toHaveLength(2);
  });

  it('leaves a pod with no ship loss in reach on its own', () => {
    const groups = groupVictimKills([
      view(2, '2026-09-30T05:40:00Z', 7, CAPSULE),
      view(1, '2026-09-30T05:20:00Z', 7),
    ]);
    expect(groups).toHaveLength(2);
  });

  it('keeps the same pilot dying again much later as a separate group', () => {
    const groups = groupVictimKills([
      view(2, '2026-09-30T05:20:00Z', 7),
      view(1, '2026-09-30T04:50:00Z', 7),
    ]);
    expect(groups).toHaveLength(2);
  });

  it('never groups kills with no victim pilot', () => {
    const groups = groupVictimKills([
      view(1, '2026-09-30T05:20:00Z', null),
      view(2, '2026-09-30T05:20:10Z', null),
    ]);
    expect(groups).toHaveLength(2);
  });
});
