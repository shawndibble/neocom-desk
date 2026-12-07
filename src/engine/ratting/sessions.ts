import type { WalletJournalEntry } from '@/esi/endpoints';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';
import {
  killsByFaction,
  parseBountyKills,
  type BountyKill,
} from '@/features/character/bountyKills';

export const TICK_MS = 20 * MINUTE_MS;
export const SESSION_GAP_MS = 2 * TICK_MS;
export const MIN_BEST_HOURS = 1;

type Tick = Pick<
  WalletJournalEntry,
  'date' | 'ref_type' | 'amount' | 'tax' | 'context_id' | 'context_id_type' | 'reason'
>;

export interface SessionSystem {
  systemId: number | null;
  isk: number;
  tax: number;
  ticks: number;
  kills: BountyKill[];
}

export interface RattingSession {
  start: number;
  end: number;
  durationMs: number;
  ticks: number;
  isk: number;
  tax: number;
  systemId: number | null;
  bySystem: SessionSystem[];
  kills: number;
  faction: string | null;
}

export interface SystemSummary {
  systemId: number;
  sessions: number;
  hours: number;
  isk: number;
  tax: number;
  iskPerHour: number;
  kills: BountyKill[];
}

export interface RattingSummary {
  isk: number;
  essIsk: number;
  hours: number;
  iskPerHour: number | null;
  systems: SystemSummary[];
  best: SystemSummary | null;
}

export const isBountyTick = (entry: Pick<Tick, 'ref_type'>) =>
  entry.ref_type.startsWith('bounty_prize');

const systemOf = (entry: Tick): number | null =>
  entry.context_id_type === 'system_id' && typeof entry.context_id === 'number'
    ? entry.context_id
    : null;

function mergeKills(into: Map<number, number>, kills: readonly BountyKill[] | null) {
  for (const { typeId, count } of kills ?? []) into.set(typeId, (into.get(typeId) ?? 0) + count);
}

const killList = (counts: ReadonlyMap<number, number>): BountyKill[] =>
  [...counts].map(([typeId, count]) => ({ typeId, count }));

export function topFaction(
  kills: readonly BountyKill[],
  factions: ReadonlyMap<number, string | null>
): string | null {
  return killsByFaction(kills, factions).find((group) => group.faction !== null)?.faction ?? null;
}

function sessionOf(
  ticks: readonly Tick[],
  factions: ReadonlyMap<number, string | null>
): RattingSession {
  const times = ticks.map((entry) => Date.parse(entry.date));
  const systems = new Map<number | null, SessionSystem & { counts: Map<number, number> }>();
  const all = new Map<number, number>();
  for (const entry of ticks) {
    const id = systemOf(entry);
    const row = systems.get(id) ?? {
      systemId: id,
      isk: 0,
      tax: 0,
      ticks: 0,
      kills: [],
      counts: new Map<number, number>(),
    };
    row.isk += entry.amount ?? 0;
    row.tax += entry.tax ?? 0;
    row.ticks += 1;
    const kills = parseBountyKills(entry.reason);
    mergeKills(row.counts, kills);
    mergeKills(all, kills);
    systems.set(id, row);
  }
  const bySystem = [...systems.values()]
    .map(({ counts, ...row }) => ({ ...row, kills: killList(counts) }))
    .sort((a, b) => b.isk - a.isk || (a.systemId ?? Infinity) - (b.systemId ?? Infinity));
  const kills = killList(all);
  return {
    start: times[0]!,
    end: times[times.length - 1]!,
    durationMs: times[times.length - 1]! - times[0]! + TICK_MS,
    ticks: ticks.length,
    isk: ticks.reduce((sum, entry) => sum + (entry.amount ?? 0), 0),
    tax: ticks.reduce((sum, entry) => sum + (entry.tax ?? 0), 0),
    systemId: bySystem[0]?.systemId ?? null,
    bySystem,
    kills: kills.reduce((sum, kill) => sum + kill.count, 0),
    faction: topFaction(kills, factions),
  };
}

export function rattingSessions(
  entries: readonly Tick[],
  factions: ReadonlyMap<number, string | null> = new Map()
): RattingSession[] {
  const ticks = entries
    .filter(isBountyTick)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const groups: Tick[][] = [];
  let last = Number.NEGATIVE_INFINITY;
  for (const entry of ticks) {
    const at = Date.parse(entry.date);
    if (at - last > SESSION_GAP_MS) groups.push([]);
    groups[groups.length - 1]!.push(entry);
    last = at;
  }
  return groups.map((group) => sessionOf(group, factions));
}

export const essTotal = (entries: readonly Tick[]): number =>
  entries.reduce(
    (sum, entry) => (entry.ref_type === 'ess_escrow_transfer' ? sum + (entry.amount ?? 0) : sum),
    0
  );

export function rattingSummary(
  sessions: readonly RattingSession[],
  essIsk: number
): RattingSummary {
  const sessionIsk = sessions.reduce((sum, s) => sum + s.isk, 0);
  const hours = sessions.reduce((sum, s) => sum + s.durationMs, 0) / HOUR_MS;
  const rows = new Map<number, SystemSummary & { counts: Map<number, number> }>();
  for (const session of sessions) {
    for (const part of session.bySystem) {
      if (part.systemId === null) continue;
      const row = rows.get(part.systemId) ?? {
        systemId: part.systemId,
        sessions: 0,
        hours: 0,
        isk: 0,
        tax: 0,
        iskPerHour: 0,
        kills: [],
        counts: new Map<number, number>(),
      };
      row.sessions += 1;
      row.hours += (session.durationMs * part.ticks) / session.ticks / HOUR_MS;
      row.isk += part.isk;
      row.tax += part.tax;
      mergeKills(row.counts, part.kills);
      rows.set(part.systemId, row);
    }
  }
  const systems = [...rows.values()]
    .map(({ counts, ...row }) => ({
      ...row,
      iskPerHour: row.isk / row.hours,
      kills: killList(counts),
    }))
    .sort((a, b) => b.iskPerHour - a.iskPerHour || a.systemId - b.systemId);
  return {
    isk: sessionIsk + essIsk,
    essIsk,
    hours,
    iskPerHour: hours > 0 ? sessionIsk / hours : null,
    systems,
    best: systems.find((row) => row.hours >= MIN_BEST_HOURS) ?? null,
  };
}
