import { MINUTE_MS } from '../../../../../src/lib/age';
import { worldNow } from '../../world/clock';
import { killmail, type Killmail } from './kills';
import { PHASE_AT, SHIP } from './data';

export const ASESAMY = 30_001_689;
export const ONAZEL = 30_001_688;
export const TASH_MURKON = 10_000_020;

const BESTOWER = 1_944;
const SIGIL = 19_744;

const GANKERS = [95_300_001, 95_300_002, 95_300_003, 95_300_004, 95_300_005, 95_300_006];
const GANK_CORP = 98_300_001;

const gang = (extra: number[] = []) => [
  ...GANKERS.map((id, i) => ({
    character_id: id,
    corporation_id: GANK_CORP,
    ship_type_id: i === 5 ? SHIP.thrasher : SHIP.catalyst,
  })),
  ...extra.map((id) => ({
    character_id: id,
    corporation_id: GANK_CORP,
    ship_type_id: SHIP.catalyst,
  })),
];

const ago = (minutes: number) => PHASE_AT.route - minutes * MINUTE_MS;

function gankKills(): Killmail[] {
  return [
    killmail(
      131_200_001,
      ago(40),
      ONAZEL,
      { corporation_id: 1_000_166, ship_type_id: SHIP.iteron },
      gang([95_300_007]),
      412_000_000
    ),
    killmail(
      131_200_002,
      ago(23),
      ONAZEL,
      { corporation_id: 1_000_167, ship_type_id: BESTOWER },
      gang(),
      268_000_000
    ),
    killmail(
      131_200_003,
      ago(8),
      ASESAMY,
      { corporation_id: 1_000_166, ship_type_id: SIGIL },
      gang(),
      143_000_000
    ),
  ];
}

const OLDER: readonly (readonly [number, number, number, number])[] = [
  [131_199_801, 3 * 60 + 12, SHIP.iteron, 386_000_000],
  [131_199_802, 5 * 60 + 40, BESTOWER, 221_000_000],
  [131_199_803, 9 * 60 + 5, SHIP.venture, 31_000_000],
  [131_199_804, 14 * 60 + 30, SHIP.badger, 74_000_000],
  [131_199_805, 19 * 60 + 50, SIGIL, 162_000_000],
];

function asesamyDay(): Killmail[] {
  const older = OLDER.map(([id, minutes, ship, value]) =>
    killmail(
      id,
      ago(minutes),
      ASESAMY,
      { corporation_id: 1_000_166, ship_type_id: ship },
      gang(),
      value
    )
  );
  return [...gankKills().filter((k) => k.solar_system_id === ASESAMY), ...older];
}

const within = (kills: Killmail[], pastSeconds: number) => {
  const now = worldNow();
  return kills.filter((k) => {
    const at = Date.parse(k.killmail_time);
    return at <= now && now - at <= pastSeconds * 1000;
  });
};

export function regionKills(regionId: number, pastSeconds: number): Killmail[] {
  return regionId === TASH_MURKON ? within(gankKills(), pastSeconds) : [];
}

export function systemKills(systemId: number, pastSeconds: number): Killmail[] {
  return systemId === ASESAMY ? within(asesamyDay(), pastSeconds) : [];
}

export function systemShipKillsLastHour(): {
  system_id: number;
  ship_kills: number;
  pod_kills: number;
  npc_kills: number;
}[] {
  const recent = within(gankKills(), 3600);
  const count = (id: number) => recent.filter((k) => k.solar_system_id === id).length;
  return [ONAZEL, ASESAMY]
    .map((id) => ({ system_id: id, ship_kills: count(id), pod_kills: 0, npc_kills: 0 }))
    .filter((r) => r.ship_kills > 0);
}

const EVENING = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4, 6, 7, 8, 6, 3, 1];

export function asesamyStats(): Record<string, unknown> {
  const activity: Record<string, number[]> = {};
  for (let day = 0; day < 7; day += 1)
    activity[String(day)] = EVENING.map((n) => n * 3 + ((day + n) % 2));
  const now = new Date(worldNow());
  const months: Record<string, unknown> = {};
  for (let back = 11; back >= 0; back -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    months[`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`] = {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      shipsDestroyed: 110 + ((back * 37) % 60) + (back < 3 ? 40 : 0),
    };
  }
  return {
    type: 'solarSystemID',
    id: ASESAMY,
    activepvp: {
      kills: { type: 'kills', count: 41 },
      characters: { type: 'characters', count: 63 },
      corporations: { type: 'corporations', count: 9 },
      alliances: { type: 'alliances', count: 4 },
      ships: { type: 'ships', count: 41 },
    },
    soloRatio: 3,
    avgGangSize: 9.1,
    activity,
    months,
  };
}
