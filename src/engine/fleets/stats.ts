import { DAY_MS, MINUTE_MS } from '../../lib/age';
import { pilotMs } from './attendance';
import { opState, opSummary, type FleetOpSummary } from './ops';
import type { FleetOp } from './types';

export const ACTIVE_DAYS = 30;
export const QUIET_DAYS = 90;

export interface FleetRegular {
  characterId: number;
  ops30: number;
  ops90: number;
  minutes30: number;
  showRate: number | null;
  lastSeenAt: number;
}

export interface FleetBossStat {
  characterId: number;
  name: string;
  ops: number;
  averageFleet: number;
  showRate: number | null;
  averageLengthMs: number;
}

export interface FleetStats {
  totals: { ops: number; pilots: number; averageFleet: number };
  regulars: FleetRegular[];
  goneQuiet: FleetRegular[];
  bosses: FleetBossStat[];
}

const average = (values: number[]) =>
  values.length === 0 ? 0 : Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);

const countsForStats = (op: FleetOp, now: number) =>
  opState(op, now) === 'done' && now - op.startedAt! <= QUIET_DAYS * DAY_MS;

export function hasFleetStats(ops: readonly FleetOp[], now: number): boolean {
  return ops.some((op) => countsForStats(op, now));
}

export function fleetStats(
  ops: readonly FleetOp[],
  now: number,
  archived: ReadonlySet<number> = new Set()
): FleetStats {
  const done = ops.filter((op) => countsForStats(op, now));
  const recent = (op: FleetOp) => now - op.startedAt! <= ACTIVE_DAYS * DAY_MS;

  const rows = new Map<number, FleetRegular & { signed: number; came: number }>();
  const rowFor = (characterId: number) => {
    const row = rows.get(characterId) ?? {
      characterId,
      ops30: 0,
      ops90: 0,
      minutes30: 0,
      showRate: null,
      lastSeenAt: 0,
      signed: 0,
      came: 0,
    };
    rows.set(characterId, row);
    return row;
  };

  for (const op of done) {
    const signed = new Set(op.signUps.map((s) => s.characterId));
    for (const id of signed) rowFor(id).signed += 1;
    for (const pilot of op.attendance.pilots) {
      const row = rowFor(pilot.characterId);
      row.ops90 += 1;
      row.lastSeenAt = Math.max(row.lastSeenAt, pilot.spans.at(-1)!.to);
      if (signed.has(pilot.characterId)) row.came += 1;
      if (recent(op)) {
        row.ops30 += 1;
        row.minutes30 += Math.round(pilotMs(pilot) / MINUTE_MS);
      }
    }
  }

  const all = [...rows.values()]
    .filter((row) => row.ops90 > 0)
    .map(({ signed, came, ...row }) => ({
      ...row,
      showRate: signed === 0 ? null : Math.round((came / signed) * 100),
    }));

  const bosses = new Map<number, { name: string; summaries: FleetOpSummary[] }>();
  for (const op of done) {
    const boss = bosses.get(op.bossId) ?? { name: op.bossName, summaries: [] };
    boss.summaries.push(opSummary(op));
    bosses.set(op.bossId, boss);
  }

  const last30 = done.filter(recent);
  return {
    totals: {
      ops: last30.length,
      pilots: all.filter((r) => r.ops30 > 0).length,
      averageFleet: average(last30.map((op) => op.attendance.pilots.length)),
    },
    regulars: all.filter((r) => r.ops30 > 0).sort((a, b) => b.ops30 - a.ops30),
    goneQuiet: all
      .filter((r) => r.ops30 === 0 && !archived.has(r.characterId))
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt),
    bosses: [...bosses]
      .map(([characterId, { name, summaries }]) => {
        const signed = summaries.reduce((sum, s) => sum + s.signedUp, 0);
        const came = summaries.reduce((sum, s) => sum + s.turnedOut, 0);
        return {
          characterId,
          name,
          ops: summaries.length,
          averageFleet: average(summaries.map((s) => s.pilots)),
          showRate: signed === 0 ? null : Math.round((came / signed) * 100),
          averageLengthMs: average(summaries.map((s) => s.lengthMs)),
        };
      })
      .sort((a, b) => b.ops - a.ops),
  };
}
