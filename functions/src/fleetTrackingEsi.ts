import { ESI_BASE, esiGet } from './esiClient.js';
import type { FleetReadOutcome } from './fleetTracking.js';

const number = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export function esiFleetReader(
  fetchImpl: typeof fetch = fetch
): (
  characterId: number,
  accessToken: string,
  trackedFleetId: number | null
) => Promise<FleetReadOutcome> {
  return async (characterId, token, trackedFleetId) => {
    const fleet = await esiGet(`${ESI_BASE}/characters/${characterId}/fleet/`, {
      token,
      fetchImpl,
    });
    if (fleet.kind === 'not-found') return { kind: 'fleet-gone' };
    if (fleet.kind === 'forbidden' || fleet.kind === 'expired') return { kind: 'no-access' };
    if (fleet.kind !== 'ok') return { kind: 'unreachable' };
    const header = fleet.body as { fleet_id?: unknown; fleet_boss_id?: unknown } | null;
    if (!number(header?.fleet_id) || !number(header.fleet_boss_id)) return { kind: 'unreachable' };
    if (trackedFleetId !== null && header.fleet_id !== trackedFleetId)
      return { kind: 'fleet-gone' };
    if (header.fleet_boss_id !== characterId) return { kind: 'not-boss' };
    const members = await esiGet(`${ESI_BASE}/fleets/${header.fleet_id}/members/`, {
      token,
      fetchImpl,
    });
    if (members.kind === 'not-found') return { kind: 'fleet-gone' };
    if (members.kind === 'forbidden' || members.kind === 'expired') return { kind: 'no-access' };
    if (members.kind !== 'ok' || !Array.isArray(members.body)) return { kind: 'unreachable' };
    return {
      kind: 'members',
      fleetId: header.fleet_id,
      members: (members.body as Record<string, unknown>[]).flatMap((m) =>
        number(m.character_id) &&
        number(m.ship_type_id) &&
        number(m.solar_system_id) &&
        typeof m.join_time === 'string'
          ? [
              {
                characterId: m.character_id,
                shipTypeId: m.ship_type_id,
                systemId: m.solar_system_id,
                joinedAt: Date.parse(m.join_time),
              },
            ]
          : []
      ),
    };
  };
}
