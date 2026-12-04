import { parseInstant } from '@/engine/esiInstant';

export interface FwBucket {
  yesterday: number;
  lastWeek: number;
  total: number;
}

export interface FwStats {
  factionId: number;
  enlistedOnMs: number | null;
  currentRank: number | null;
  highestRank: number | null;
  kills: FwBucket;
  victoryPoints: FwBucket;
}

interface RawBucket {
  yesterday: number;
  last_week: number;
  total: number;
}

export interface RawFwStats {
  faction_id?: number;
  enlisted_on?: string;
  current_rank?: number;
  highest_rank?: number;
  kills: RawBucket;
  victory_points: RawBucket;
}

const count = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

const bucketOf = (raw: RawBucket): FwBucket => ({
  yesterday: count(raw.yesterday),
  lastWeek: count(raw.last_week),
  total: count(raw.total),
});

const rankOf = (rank: number | undefined): number | null =>
  rank !== undefined && Number.isInteger(rank) && rank >= 0 ? rank : null;

export function parseFwStats(raw: RawFwStats): FwStats | null {
  if (raw.faction_id === undefined) return null;
  return {
    factionId: raw.faction_id,
    enlistedOnMs: parseInstant(raw.enlisted_on),
    currentRank: rankOf(raw.current_rank),
    highestRank: rankOf(raw.highest_rank),
    kills: bucketOf(raw.kills),
    victoryPoints: bucketOf(raw.victory_points),
  };
}

export function sumFwBuckets(
  stats: readonly FwStats[],
  metric: 'kills' | 'victoryPoints'
): FwBucket {
  return stats.reduce<FwBucket>(
    (sum, s) => ({
      yesterday: sum.yesterday + s[metric].yesterday,
      lastWeek: sum.lastWeek + s[metric].lastWeek,
      total: sum.total + s[metric].total,
    }),
    { yesterday: 0, lastWeek: 0, total: 0 }
  );
}
