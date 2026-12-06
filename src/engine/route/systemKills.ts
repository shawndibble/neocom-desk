import { isPodTypeId } from '@/engine/podTypes';
import { HOUR_MS } from '@/lib/age';
import { hourlyKillCounts, KILL_WINDOW_HOURS } from './routeKillTrend';
import type { RecentKill } from './recentKills';

export const ZKILL_PAGE_LIMIT = 200;
export const RECENT_KILL_ROWS = 5;

export interface ShipsAndPods {
  ships: number;
  pods: number;
}

export interface RecentShipLoss {
  killmailId: number;
  time: number;
  shipTypeId: number | null;
  value: number | null;
}

export interface SystemKillsSummary {
  lastHour: ShipsAndPods;
  lastDay: ShipsAndPods;
  hourlyShips: number[];
  recent: RecentShipLoss[];
  capped: boolean;
}

export function summarizeSystemKills(
  kills: readonly RecentKill[],
  now: number,
  rows: number = RECENT_KILL_ROWS
): SystemKillsSummary {
  const lastHour: ShipsAndPods = { ships: 0, pods: 0 };
  const lastDay: ShipsAndPods = { ships: 0, pods: 0 };
  const shipTimes: number[] = [];
  const ships: RecentKill[] = [];
  for (const kill of kills) {
    const age = now - kill.time;
    if (age < 0 || age >= KILL_WINDOW_HOURS * HOUR_MS) continue;
    const pod = isPodTypeId(kill.victim?.shipTypeId);
    const field = pod ? 'pods' : 'ships';
    lastDay[field] += 1;
    if (age < HOUR_MS) lastHour[field] += 1;
    if (!pod) {
      shipTimes.push(kill.time);
      ships.push(kill);
    }
  }
  const recent = ships
    .sort((a, b) => b.time - a.time)
    .slice(0, rows)
    .map((kill) => ({
      killmailId: kill.killmailId,
      time: kill.time,
      shipTypeId: kill.victim?.shipTypeId ?? null,
      value: kill.value ?? null,
    }));
  return {
    lastHour,
    lastDay,
    hourlyShips: hourlyKillCounts(shipTimes, now, KILL_WINDOW_HOURS),
    recent,
    capped: kills.length >= ZKILL_PAGE_LIMIT,
  };
}
