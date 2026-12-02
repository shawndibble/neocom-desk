import { esiFetch, type EsiResult } from '../client';
import type { EndpointOptions } from './options';

export interface FactionWarfareSystem {
  contested: 'captured' | 'contested' | 'uncontested' | 'vulnerable';
  occupier_faction_id: number;
  owner_faction_id: number;
  solar_system_id: number;
  victory_points: number;
  victory_points_threshold: number;
}

export function getFactionWarfareSystems(
  options: EndpointOptions = {}
): Promise<EsiResult<FactionWarfareSystem[]>> {
  return esiFetch<FactionWarfareSystem[]>('/fw/systems', {
    ...options,
    endpointId: 'getFactionWarfareSystems',
  });
}
