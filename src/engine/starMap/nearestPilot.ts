import { cloneJumpCooldown } from '@/engine/clone/cloneJump';

export interface PilotClones {
  jump_clones: readonly { location_id: number }[];
  last_clone_jump_date?: string;
}

export interface PilotReads {
  characterId: number;
  systemId: number | null;
  clones: PilotClones | null;
  synchronizingLevel: number;
}

export type PilotOrigin =
  | { kind: 'pilot'; characterId: number; systemId: number }
  | { kind: 'clone'; characterId: number; systemId: number; readyAt: number | null };

export type NearestPilot = PilotOrigin & { jumps: number };

export function pilotOrigins(
  pilots: readonly PilotReads[],
  cloneSystems: ReadonlyMap<number, number>,
  now: number
): PilotOrigin[] {
  return pilots.flatMap((p): PilotOrigin[] => {
    const own: PilotOrigin[] =
      p.systemId === null
        ? []
        : [{ kind: 'pilot', characterId: p.characterId, systemId: p.systemId }];
    if (!p.clones) return own;
    const cooldown = cloneJumpCooldown(
      p.clones.last_clone_jump_date,
      p.synchronizingLevel,
      new Date(now)
    );
    const readyAt = cooldown.onCooldown ? (cooldown.readyAt?.getTime() ?? null) : null;
    const clones = p.clones.jump_clones.flatMap((c): PilotOrigin[] => {
      const systemId = cloneSystems.get(c.location_id);
      return systemId === undefined
        ? []
        : [{ kind: 'clone', characterId: p.characterId, systemId, readyAt }];
    });
    return [...own, ...clones];
  });
}

function waitOf(origin: PilotOrigin): number {
  return origin.kind === 'pilot' ? -1 : (origin.readyAt ?? 0);
}

export function nearestPilot(
  origins: readonly PilotOrigin[],
  jumpsFrom: ReadonlyMap<number, number | null>
): NearestPilot | null {
  let best: NearestPilot | null = null;
  for (const origin of origins) {
    const jumps = jumpsFrom.get(origin.systemId);
    if (jumps === undefined || jumps === null) continue;
    if (
      best === null ||
      jumps < best.jumps ||
      (jumps === best.jumps && waitOf(origin) < waitOf(best))
    ) {
      best = { ...origin, jumps };
    }
  }
  return best;
}
