import { cloneJumpCooldown } from '@/engine/clone/cloneJump';
import type { CharacterClones } from '@/esi/endpoints';

export interface CharacterReads {
  characterId: number;
  systemId: number | null;
  clones: Pick<CharacterClones, 'jump_clones' | 'last_clone_jump_date'> | null;
  synchronizingLevel: number;
}

export type PilotOrigin =
  | { kind: 'character'; characterId: number; systemId: number }
  | { kind: 'clone'; characterId: number; systemId: number; readyAt: number | null };

export type NearestPilot = PilotOrigin & { jumps: number };

export function pilotOrigins(
  characters: readonly CharacterReads[],
  cloneSystems: ReadonlyMap<number, number>,
  now: number
): PilotOrigin[] {
  return characters.flatMap((c): PilotOrigin[] => {
    const own: PilotOrigin[] =
      c.systemId === null
        ? []
        : [{ kind: 'character', characterId: c.characterId, systemId: c.systemId }];
    if (!c.clones) return own;
    const cooldown = cloneJumpCooldown(
      c.clones.last_clone_jump_date,
      c.synchronizingLevel,
      new Date(now)
    );
    const readyAt = cooldown.onCooldown ? (cooldown.readyAt?.getTime() ?? null) : null;
    const clones = c.clones.jump_clones.flatMap((clone): PilotOrigin[] => {
      const systemId = cloneSystems.get(clone.location_id);
      return systemId === undefined
        ? []
        : [{ kind: 'clone', characterId: c.characterId, systemId, readyAt }];
    });
    return [...own, ...clones];
  });
}

function closer(a: NearestPilot, b: NearestPilot): boolean {
  if (a.jumps !== b.jumps) return a.jumps < b.jumps;
  if (a.kind !== b.kind) return a.kind === 'character';
  if (a.kind === 'clone' && b.kind === 'clone') return (a.readyAt ?? 0) < (b.readyAt ?? 0);
  return false;
}

export function nearestPilot(
  origins: readonly PilotOrigin[],
  jumpsFrom: ReadonlyMap<number, number | null>
): NearestPilot | null {
  let best: NearestPilot | null = null;
  for (const origin of origins) {
    const jumps = jumpsFrom.get(origin.systemId);
    if (jumps === undefined || jumps === null) continue;
    const candidate = { ...origin, jumps };
    if (best === null || closer(candidate, best)) best = candidate;
  }
  return best;
}
