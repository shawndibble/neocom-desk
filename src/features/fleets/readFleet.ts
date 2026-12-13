import { getCharacterFleet, getFleetMembers } from '@/esi/endpoints';
import { EsiError } from '@/esi/errors';
import type { FleetReading } from '@/engine/fleets/attendance';

export type FleetOutcome =
  | { kind: 'members'; fleetId: number; members: FleetReading[] }
  | { kind: 'fleet-gone' }
  | { kind: 'not-boss' }
  | { kind: 'no-access' }
  | { kind: 'unreachable' };

export async function readFleet(
  characterId: number,
  trackedFleetId: number | null
): Promise<FleetOutcome> {
  try {
    const { data: fleet } = await getCharacterFleet(characterId);
    if (!fleet) return { kind: 'unreachable' };
    if (trackedFleetId !== null && fleet.fleet_id !== trackedFleetId) return { kind: 'fleet-gone' };
    if (fleet.fleet_boss_id !== characterId) return { kind: 'not-boss' };
    const { data: members } = await getFleetMembers(characterId, fleet.fleet_id);
    if (!members) return { kind: 'unreachable' };
    return {
      kind: 'members',
      fleetId: fleet.fleet_id,
      members: members.map((m) => ({
        characterId: m.character_id,
        shipTypeId: m.ship_type_id,
        systemId: m.solar_system_id,
        joinedAt: Date.parse(m.join_time),
      })),
    };
  } catch (error) {
    if (error instanceof EsiError && error.status === 404) return { kind: 'fleet-gone' };
    if (error instanceof EsiError && error.status === 403) return { kind: 'no-access' };
    return { kind: 'unreachable' };
  }
}
