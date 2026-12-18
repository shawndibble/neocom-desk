import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';
import { worldNow } from '../../world/clock';
import { ARDEN, MIRA } from '../../world/cast';
import {
  ASHFALL,
  CORP_MEMBER_RETRIEVER,
  DUNMORE,
  HFIND,
  ITHC,
  KORVIN,
  MIRA_KILL,
  NELL,
  RAVEL,
  RETRIEVER_LOSS,
  SABLE,
  SHIP,
  SYS,
  T0,
  TAMSIN,
  THRASHER_KILL,
  VESNA,
  type Person,
} from './data';

const mix = (n: number): number => {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) % 1000;
};

type Labelled = 'highsec' | 'lowsec';
const HIGH_SYSTEMS = [
  SYS.badivefi,
  SYS.ashab,
  SYS.amarr,
  SYS.khanidPrime,
  SYS.kihtaled,
  SYS.hostni,
];
const LOW_SYSTEMS = [SYS.efa, SYS.nourbal];

interface Spec {
  recent: number;
  older: number;
  lastAgeHours: number;
  lowShare?: number;
  victims: readonly (readonly [number, number])[];
  flies: readonly (readonly [number, number])[];
  mates: number;
  mateCorp: number;
  mateAlliance?: number;
}

const expand = (weights: readonly (readonly [number, number])[]): number[] =>
  weights.flatMap(([id, n]) => Array.from({ length: n }, () => id));

const GHOST = (base: number, n: number) => base * 1000 + (n % 9) + 1;

const SPECS: Record<number, Spec> = {
  [KORVIN.id]: {
    recent: 62,
    older: 70,
    lastAgeHours: 9.6,
    lowShare: 0.08,
    victims: [
      [SHIP.mastodon, 11],
      [SHIP.procurer, 8],
      [SHIP.retriever, 6],
      [SHIP.venture, 2],
      [SHIP.hulk, 1],
      [SHIP.iteron, 1],
    ],
    flies: [
      [SHIP.thrasher, 9],
      [SHIP.catalyst, 7],
      [SHIP.tornado, 4],
    ],
    mates: 7,
    mateCorp: ASHFALL.id,
    mateAlliance: ITHC.id,
  },
  [SABLE.id]: {
    recent: 34,
    older: 40,
    lastAgeHours: 20,
    lowShare: 0.05,
    victims: [
      [SHIP.procurer, 8],
      [SHIP.mastodon, 6],
      [SHIP.retriever, 5],
      [SHIP.venture, 2],
    ],
    flies: [
      [SHIP.catalyst, 6],
      [SHIP.thrasher, 4],
    ],
    mates: 6,
    mateCorp: ASHFALL.id,
    mateAlliance: ITHC.id,
  },
  [VESNA.id]: {
    recent: 6,
    older: 9,
    lastAgeHours: 70,
    victims: [
      [SHIP.venture, 3],
      [SHIP.retriever, 2],
    ],
    flies: [[SHIP.catalyst, 1]],
    mates: 5,
    mateCorp: ASHFALL.id,
    mateAlliance: ITHC.id,
  },
  [DUNMORE.id]: {
    recent: 2,
    older: 4,
    lastAgeHours: 300,
    victims: [[SHIP.venture, 1]],
    flies: [[SHIP.thrasher, 1]],
    mates: 4,
    mateCorp: ASHFALL.id,
    mateAlliance: ITHC.id,
  },
  [RAVEL.id]: {
    recent: 5,
    older: 12,
    lastAgeHours: 110,
    victims: [
      [SHIP.procurer, 2],
      [SHIP.hulk, 1],
    ],
    flies: [[SHIP.tornado, 1]],
    mates: 5,
    mateCorp: 98_100_002,
    mateAlliance: ITHC.id,
  },
  [TAMSIN.id]: {
    recent: 1,
    older: 3,
    lastAgeHours: 400,
    victims: [[SHIP.venture, 1]],
    flies: [[SHIP.catalyst, 1]],
    mates: 3,
    mateCorp: 98_100_002,
    mateAlliance: ITHC.id,
  },
  95_200_017: {
    recent: 4,
    older: 3,
    lastAgeHours: 200,
    victims: [[SHIP.venture, 1]],
    flies: [[SHIP.rifter, 1]],
    mates: 0,
    mateCorp: 98_200_005,
  },
};

export interface Killmail {
  killmail_id: number;
  killmail_time: string;
  solar_system_id: number;
  victim: Record<string, unknown>;
  attackers: Record<string, unknown>[];
  zkb: Record<string, unknown>;
}

const iso = (ms: number): string => new Date(ms).toISOString().replace('.000Z', 'Z');

export interface PartySpec {
  character_id?: number;
  corporation_id?: number;
  alliance_id?: number;
  ship_type_id: number;
}

export function killmail(
  id: number,
  atMs: number,
  systemId: number,
  victim: PartySpec,
  attackers: (PartySpec & { final_blow?: boolean; damage_done?: number })[],
  value: number,
  space: Labelled = 'highsec'
): Killmail {
  return {
    killmail_id: id,
    killmail_time: iso(atMs),
    solar_system_id: systemId,
    victim: { ...victim, damage_taken: 4200 },
    attackers: attackers.map((a, i) => ({
      damage_done: a.damage_done ?? 900 - i * 40,
      final_blow: a.final_blow ?? i === 0,
      ...a,
    })),
    zkb: {
      hash: `${(id * 7919).toString(16).padStart(8, '0')}c4d1e9a7b3f20586d1a94c7e3b20f61`,
      totalValue: value,
      locationID: 40_000_000 + (id % 90_000),
      labels: [`loc:${space}`, 'pvp', attackers.length === 1 ? 'solo' : 'gang'],
      npc: false,
      solo: attackers.length === 1,
    },
  };
}

export function generatedKills(person: Person): Killmail[] {
  const spec = SPECS[person.id];
  if (!spec) return [];
  const now = worldNow();
  const victims = expand(spec.victims);
  const flies = expand(spec.flies);
  const total = spec.recent + spec.older;
  const out: Killmail[] = [];
  for (let i = 0; i < total; i += 1) {
    const ageMs =
      i < spec.recent
        ? spec.lastAgeHours * HOUR_MS + (i * (86 * DAY_MS)) / Math.max(1, spec.recent)
        : 96 * DAY_MS + ((i - spec.recent) * 230 * DAY_MS) / Math.max(1, spec.older);
    const low = mix(person.id + i * 31) / 1000 < (spec.lowShare ?? 0);
    const space: Labelled = low ? 'lowsec' : 'highsec';
    const systems = low ? LOW_SYSTEMS : HIGH_SYSTEMS;
    const system = systems[mix(person.id + i * 7) % systems.length]!;
    const victimShip = victims[(i * 5 + mix(person.id)) % victims.length]!;
    const own = flies[(i * 3) % flies.length]!;
    const mates = Math.min(spec.mates, 2 + (mix(person.id * 3 + i) % (spec.mates + 1)));
    const attackers: (PartySpec & { final_blow?: boolean })[] = [
      {
        character_id: person.id,
        corporation_id: person.corpId,
        ...(spec.mateAlliance ? { alliance_id: spec.mateAlliance } : {}),
        ship_type_id: own,
        final_blow: true,
      },
      ...Array.from({ length: mates }, (_, m) => ({
        character_id: GHOST(spec.mateCorp % 1000, i + m),
        corporation_id: spec.mateCorp,
        ...(spec.mateAlliance ? { alliance_id: spec.mateAlliance } : {}),
        ship_type_id: flies[(i + m + 1) % flies.length]!,
      })),
    ];
    out.push(
      killmail(
        140_000_000 + (person.id % 1000) * 400 + (total - i),
        now - ageMs,
        system,
        {
          character_id: 96_000_000 + ((person.id * 13 + i) % 500_000),
          corporation_id: 98_900_000 + (i % 40),
          ship_type_id: victimShip,
        },
        attackers,
        6_000_000 + mix(i + person.id) * 90_000,
        space
      )
    );
  }
  return out;
}

export function miraKillmail(): Killmail {
  return killmail(
    MIRA_KILL.id,
    MIRA_KILL.at,
    SYS.badivefi,
    { character_id: MIRA.id, corporation_id: HFIND.id, ship_type_id: SHIP.procurer },
    [
      {
        character_id: SABLE.id,
        corporation_id: ASHFALL.id,
        alliance_id: ITHC.id,
        ship_type_id: SHIP.catalyst,
        final_blow: true,
      },
      {
        character_id: NELL.id,
        corporation_id: NELL.corpId,
        ship_type_id: SHIP.thrasher,
      },
      {
        character_id: KORVIN.id,
        corporation_id: ASHFALL.id,
        alliance_id: ITHC.id,
        ship_type_id: SHIP.tornado,
      },
    ],
    MIRA_KILL.value
  );
}

const NELL_EVENTS: readonly (readonly [
  daysFromT0: number,
  system: number,
  mateIsWatch: boolean,
])[] = [
  [-210, SYS.badivefi, true],
  [-160, SYS.ashab, true],
  [-120, SYS.amarr, false],
  [-71, SYS.badivefi, true],
  [-33, SYS.khanidPrime, true],
  [-9, SYS.badivefi, true],
  [2.3, SYS.badivefi, true],
  [3.6, SYS.ashab, true],
  [5.1, SYS.amarr, false],
  [6.2, SYS.badivefi, true],
];

export function nellKills(): Killmail[] {
  const out: Killmail[] = [];
  NELL_EVENTS.forEach(([days, system, watch], i) => {
    const flown = i % 3 === 2 ? SHIP.thrasher : SHIP.catalyst;
    const mateCorp = watch ? ASHFALL.id : 98_200_005;
    out.push(
      killmail(
        150_000_000 + i,
        T0 + days * DAY_MS,
        system,
        {
          character_id: 97_000_000 + i,
          corporation_id: 98_950_000 + i,
          ship_type_id: i % 2 === 0 ? SHIP.venture : SHIP.retriever,
        },
        [
          {
            character_id: NELL.id,
            corporation_id: NELL.corpId,
            ship_type_id: flown,
            final_blow: false,
          },
          {
            character_id: watch ? SABLE.id : 95_900_100 + i,
            corporation_id: mateCorp,
            ...(watch ? { alliance_id: ITHC.id } : {}),
            ship_type_id: SHIP.catalyst,
            final_blow: true,
          },
        ],
        9_000_000 + i * 1_300_000
      )
    );
  });
  out.push(miraKillmail());
  return out;
}

const HFIND_LOSS_AGES: readonly number[] = [9.5, 17, 24.5];
const HFIND_KILL_AGES: readonly number[] = [12.5, 16, 19, 23.5, 27, 33, 41, 66, 95];

export function hfindKills(): { kills: Killmail[]; losses: Killmail[] } {
  const now = worldNow();
  const kills: Killmail[] = HFIND_KILL_AGES.map((ageDays, i) =>
    killmail(
      160_000_000 + i,
      now - ageDays * DAY_MS,
      SYS.badivefi,
      {
        character_id: 98_000_000 + 700 + i,
        corporation_id: 98_300_000 + i,
        ship_type_id: i % 2 === 0 ? SHIP.catalyst : SHIP.thrasher,
      },
      [
        {
          character_id: ARDEN.id,
          corporation_id: HFIND.id,
          ship_type_id: SHIP.rifter,
          final_blow: true,
        },
      ],
      3_400_000 + i * 400_000
    )
  );
  const losses: Killmail[] = HFIND_LOSS_AGES.map((ageDays, i) =>
    killmail(
      161_000_000 + i,
      now - ageDays * DAY_MS,
      SYS.badivefi,
      { character_id: MIRA.id, corporation_id: HFIND.id, ship_type_id: SHIP.venture },
      [
        {
          character_id: 98_000_000 + 800 + i,
          corporation_id: 98_300_100 + i,
          ship_type_id: SHIP.catalyst,
          final_blow: true,
        },
      ],
      4_100_000 + i * 600_000
    )
  );
  const absolute = (t: number) => t <= now;
  if (absolute(THRASHER_KILL.at)) {
    kills.push(
      killmail(
        THRASHER_KILL.id,
        THRASHER_KILL.at,
        SYS.badivefi,
        {
          character_id: DUNMORE.id,
          corporation_id: ASHFALL.id,
          alliance_id: ITHC.id,
          ship_type_id: SHIP.thrasher,
        },
        [
          {
            character_id: ARDEN.id,
            corporation_id: HFIND.id,
            ship_type_id: SHIP.rifter,
            final_blow: true,
          },
        ],
        11_900_000
      )
    );
  }
  if (absolute(MIRA_KILL.at)) {
    const mail = miraKillmail();
    losses.push(mail);
  }
  if (absolute(RETRIEVER_LOSS.at)) {
    losses.push(
      killmail(
        RETRIEVER_LOSS.id,
        RETRIEVER_LOSS.at,
        SYS.badivefi,
        {
          character_id: CORP_MEMBER_RETRIEVER,
          corporation_id: HFIND.id,
          ship_type_id: SHIP.retriever,
        },
        [
          {
            character_id: VESNA.id,
            corporation_id: ASHFALL.id,
            alliance_id: ITHC.id,
            ship_type_id: SHIP.thrasher,
            final_blow: true,
          },
        ],
        16_500_000
      )
    );
  }
  return { kills, losses };
}

export function killsOf(person: Person): Killmail[] {
  const now = worldNow();
  const own = person.id === NELL.id ? nellKills() : generatedKills(person);
  const extra = person.id === SABLE.id ? [miraKillmail()] : [];
  return [...own, ...extra]
    .filter((mail) => Date.parse(mail.killmail_time) <= now)
    .sort((a, b) => b.killmail_id - a.killmail_id);
}

export function lossesOf(): Killmail[] {
  return [];
}

const topAllTime = (ships: readonly (readonly [number, number])[]) => [
  { type: 'ship', data: ships.map(([shipTypeID, kills]) => ({ shipTypeID, kills })) },
];

export function statsFor(
  entity: 'characterID' | 'corporationID' | 'allianceID',
  id: number
): Record<string, unknown> {
  if (entity === 'characterID') {
    const spec = SPECS[id];
    if (!spec) return { error: 'Invalid type or id' };
    const kills = (spec.recent + spec.older) * (id === KORVIN.id ? 11 : 4);
    const losses = Math.max(1, Math.round(kills / (id === KORVIN.id ? 25 : 9)));
    return {
      shipsDestroyed: kills,
      shipsLost: losses,
      iskDestroyed: kills * 105_000_000,
      iskLost: losses * 60_000_000,
      soloKills: Math.round(kills * 0.07),
      dangerRatio: id === KORVIN.id ? 94 : id === SABLE.id ? 88 : 61,
      gangRatio: id === KORVIN.id ? 78 : 71,
      topAllTime: topAllTime(
        id === KORVIN.id
          ? [
              [SHIP.thrasher, 512],
              [SHIP.catalyst, 411],
              [SHIP.tornado, 262],
              [SHIP.coercer, 90],
              [SHIP.rifter, 41],
            ]
          : [
              [SHIP.catalyst, 120],
              [SHIP.thrasher, 80],
            ]
      ),
    };
  }
  if (entity === 'corporationID') {
    if (id === ASHFALL.id) {
      return {
        shipsDestroyed: 3_912,
        shipsLost: 604,
        iskDestroyed: 982_400_000_000,
        iskLost: 71_300_000_000,
        soloKills: 241,
        dangerRatio: 84,
        gangRatio: 76,
        topAllTime: topAllTime([
          [SHIP.catalyst, 1_204],
          [SHIP.thrasher, 1_038],
          [SHIP.tornado, 688],
          [SHIP.coercer, 301],
        ]),
        info: { memberCount: 31 },
      };
    }
    if (id === HFIND.id) {
      return {
        shipsDestroyed: 214,
        shipsLost: 96,
        iskDestroyed: 41_800_000_000,
        iskLost: 17_900_000_000,
        soloKills: 18,
        dangerRatio: 22,
        gangRatio: 31,
        topAllTime: topAllTime([
          [SHIP.rifter, 61],
          [SHIP.catalyst, 22],
        ]),
        info: { memberCount: 12 },
      };
    }
    return { error: 'Invalid type or id' };
  }
  if (id === ITHC.id) {
    return {
      shipsDestroyed: 18_204,
      shipsLost: 3_010,
      iskDestroyed: 4_610_000_000_000,
      iskLost: 402_000_000_000,
      soloKills: 1_020,
      dangerRatio: 81,
      gangRatio: 83,
      topAllTime: topAllTime([
        [SHIP.catalyst, 5_104],
        [SHIP.thrasher, 4_520],
        [SHIP.tornado, 2_910],
      ]),
      info: { memberCount: 142 },
    };
  }
  return { error: 'Invalid type or id' };
}
