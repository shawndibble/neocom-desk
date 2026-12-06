import { empireFactionOf, type EmpireFaction } from '@/engine/empireFactions';
import { clamp } from '@/engine/math';
import type { FactionWarfareSystem } from '@/esi/endpoints/factionWarfare';

export interface FwSystemState {
  faction: EmpireFaction;
  contested: number;
  vulnerable: boolean;
}

const FW_ENEMY: Record<EmpireFaction, EmpireFaction> = {
  amarr: 'minmatar',
  minmatar: 'amarr',
  caldari: 'gallente',
  gallente: 'caldari',
};

export const FW_SIDES = ['enemy', 'own', 'any'] as const;
export type FwSide = (typeof FW_SIDES)[number];

export const FW_CONTESTED_STEPS = [0, 25, 50, 75] as const;
export type FwContestedStep = (typeof FW_CONTESTED_STEPS)[number];

export interface FwFilter {
  side: FwSide;
  pilotFaction: EmpireFaction | null;
  minContested: FwContestedStep;
  vulnerableOnly: boolean;
}

export function parseFwSystems(systems: readonly FactionWarfareSystem[]) {
  const values = new Map<number, FwSystemState>();
  for (const s of systems) {
    const faction = empireFactionOf(s.occupier_faction_id);
    if (faction === null) continue;
    const fraction =
      s.victory_points_threshold > 0 ? s.victory_points / s.victory_points_threshold : 0;
    values.set(s.solar_system_id, {
      faction,
      contested: clamp(Math.round(fraction * 100), 0, 100),
      vulnerable: s.contested === 'vulnerable',
    });
  }
  return values;
}

function sideMatches({ faction }: FwSystemState, { side, pilotFaction }: FwFilter) {
  if (side === 'any' || pilotFaction === null) return true;
  return faction === (side === 'own' ? pilotFaction : FW_ENEMY[pilotFaction]);
}

export const fwMatches = (state: FwSystemState, filter: FwFilter) =>
  sideMatches(state, filter) &&
  state.contested >= filter.minContested &&
  (!filter.vulnerableOnly || state.vulnerable);
