import { INFOMORPH_SYNCHRONIZING_SKILL_ID } from '@/engine/clone/cloneJump';
import { nearestPilot, pilotOrigins, type NearestPilot } from '@/engine/starMap/nearestPilot';
import { readCachedRows } from '@/esi/cache';
import type { CharacterClones, CharacterSkills } from '@/esi/endpoints';
import { KEY as CLONES_KEY } from '@/features/character/clones';
import { LOCATION_KEY } from '@/features/character/location';
import { loadStationSystemId } from '@/features/character/stations';
import { readCachedStructures } from '@/features/character/structures';
import { loadSystemName } from '@/features/character/systemSecurity';
import { KEYS as SKILL_KEYS } from '@/features/skills/data';
import { jumpsBetween, type JumpBasis } from '@/features/route/jumpBasis';

export type NearestPilotLine = NearestPilot & { systemName: string | null };

async function cloneSystems(clones: readonly CharacterClones[]): Promise<Map<number, number>> {
  const all = clones.flatMap((c) => c.jump_clones);
  const stationIds = [
    ...new Set(all.filter((c) => c.location_type === 'station').map((c) => c.location_id)),
  ];
  const structureIds = all.filter((c) => c.location_type === 'structure').map((c) => c.location_id);
  const [stations, structures] = await Promise.all([
    Promise.all(stationIds.map((id) => loadStationSystemId(id).catch(() => null))),
    readCachedStructures(structureIds),
  ]);
  const systems = new Map<number, number>();
  stationIds.forEach((id, i) => {
    const systemId = stations[i];
    if (systemId !== null) systems.set(id, systemId);
  });
  for (const [id, { systemId }] of structures) if (systemId !== null) systems.set(id, systemId);
  return systems;
}

export async function loadNearestPilot(
  systemId: number,
  characterIds: readonly number[],
  basis: Pick<JumpBasis, 'rules' | 'network'>,
  now: number = Date.now()
): Promise<NearestPilotLine | null> {
  const [locations, clones, skills] = await Promise.all([
    readCachedRows<number | null>(characterIds, LOCATION_KEY),
    readCachedRows<CharacterClones>(characterIds, CLONES_KEY),
    readCachedRows<CharacterSkills>(characterIds, SKILL_KEYS.skills),
  ]);
  const systems = await cloneSystems([...clones.values()].map((c) => c.data));
  const origins = pilotOrigins(
    characterIds.map((characterId) => ({
      characterId,
      systemId: locations.get(characterId)?.data ?? null,
      clones: clones.get(characterId)?.data ?? null,
      synchronizingLevel:
        skills
          .get(characterId)
          ?.data.skills.find((s) => s.skill_id === INFOMORPH_SYNCHRONIZING_SKILL_ID)
          ?.active_skill_level ?? 0,
    })),
    systems,
    now
  );
  const from = [...new Set(origins.map((o) => o.systemId))];
  const jumps = await Promise.all(
    from.map(async (origin): Promise<[number, number | null]> => {
      const result = await jumpsBetween(origin, systemId, basis);
      return [origin, result.kind === 'known' ? result.jumps : null];
    })
  );
  const best = nearestPilot(origins, new Map(jumps));
  if (!best) return null;
  const systemName =
    best.kind === 'clone' ? await loadSystemName(best.systemId).catch(() => null) : null;
  return { ...best, systemName };
}
