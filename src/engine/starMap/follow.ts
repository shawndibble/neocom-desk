export const FOLLOW_AHEAD = 3;

export interface FollowProgress {
  index: number;
  stop: number;
  stops: number;
  jumpsLeft: number;
  next: number[];
}

export function followProgress(
  rows: readonly { systemId: number }[],
  stopIndexes: readonly number[],
  systemId: number,
  after = 0
): FollowProgress | null {
  const later = rows.findIndex((row, i) => i >= after && row.systemId === systemId);
  const index = later >= 0 ? later : rows.findIndex((row) => row.systemId === systemId);
  if (index < 0) return null;
  const heading = stopIndexes.findIndex((at) => at >= index);
  return {
    index,
    stop: heading < 0 ? stopIndexes.length : heading + 1,
    stops: stopIndexes.length,
    jumpsLeft: rows.length - 1 - index,
    next: rows.slice(index + 1, index + 1 + FOLLOW_AHEAD).map((row) => row.systemId),
  };
}
