import type { WaypointCutOff } from '@/engine/route/waypoints';
import { setWaypointsInGame, type SetWaypointsResult } from './sendWaypoints';

export interface PendingParts {
  key: string;
  parts: number[][];
  next: number;
  cutOff: WaypointCutOff | null;
}

export async function sendNextPart(
  characterId: number,
  pending: PendingParts
): Promise<{ result: SetWaypointsResult; part: number[]; pending: PendingParts | null }> {
  const part = pending.parts[pending.next];
  const result = await setWaypointsInGame(characterId, part);
  if (!result.ok) return { result, part, pending: pending.next > 0 ? pending : null };
  const next = pending.next + 1;
  return { result, part, pending: next < pending.parts.length ? { ...pending, next } : null };
}
