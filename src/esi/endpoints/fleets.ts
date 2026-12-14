import { esiFetch } from '../client';
import type { EsiResult } from '../client';
import { characterGet } from './characterRequest';
import type { EndpointOptions } from './options';

export interface CharacterFleet {
  fleet_id: number;
  fleet_boss_id: number;
  role: 'fleet_commander' | 'wing_commander' | 'squad_commander' | 'squad_member';
  wing_id: number;
  squad_id: number;
}

export interface FleetMember {
  character_id: number;
  ship_type_id: number;
  solar_system_id: number;
  join_time: string;
  role: CharacterFleet['role'];
  takes_fleet_warp: boolean;
  wing_id: number;
  squad_id: number;
}

export function getCharacterFleet(
  characterId: number,
  options: EndpointOptions = {}
): Promise<EsiResult<CharacterFleet>> {
  return characterGet<CharacterFleet>('getCharacterFleet', characterId, options);
}

export function getFleetMembers(
  characterId: number,
  fleetId: number,
  options: EndpointOptions = {}
): Promise<EsiResult<FleetMember[]>> {
  return esiFetch<FleetMember[]>(`/fleets/${fleetId}/members`, {
    ...options,
    characterId,
    endpointId: 'getFleetMembers',
  });
}
