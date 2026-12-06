import i18n from 'i18next';
import {
  rankNearest,
  stationsWithService,
  type NearestCandidate,
  type NearestPlace,
} from '@/engine/starMap/nearest';
import { fwMatches, type FwFilter } from '@/engine/starMap/fwNearest';
import type { StarMapModel } from '@/engine/starMap/model';
import { securityBand } from '@/engine/securityStatus';
import type { AgentLevel } from '@/engine/standings';
import { loadAgentAccessMarks, type AgentAccessMark } from '@/features/standings/agentStandings';
import { loadReprocessingTaxMarks } from '@/features/standings/reprocessingTaxMarks';
import type { JumpBasis } from '@/features/route/jumpBasis';
import { localJumpDistances } from '@/features/route/localRoute';
import { loadIncursions } from '@/features/travel/incursionsData';
import { fwFigureText, loadFwSystems } from '@/features/travel/starMap/layers/fwLayer';
import { loadTheraConnections } from '@/lib/eveScout';
import { TRADE_HUBS } from '@/market/hubs';
import { loadAgents } from '@/sde/agents';
import { loadNpcStations, loadStationServices } from '@/sde/loadMarketSde';
import type { StationServiceKey } from '@/sde/marketTypes';
import { loadNpcCorporations } from '@/sde/npcCorporations';

export const NEAREST_KINDS = [
  'hub',
  'highsec',
  'station',
  'incursion',
  'hole',
  'agent',
  'fw',
] as const;
export type NearestKind = (typeof NEAREST_KINDS)[number];

export const AGENT_DIVISIONS = { security: 24, distribution: 22, mining: 23 } as const;
export type AgentDivision = keyof typeof AGENT_DIVISIONS;

export interface NearestQuery {
  kind: NearestKind;
  service: StationServiceKey;
  division: AgentDivision;
  level: AgentLevel;
  fw: FwFilter;
  characterId: number | null;
}

export interface NearestResult extends NearestPlace {
  access?: AgentAccessMark;
  taxPct?: number;
}

export const nearestUsesCharacter = ({ kind, service }: Pick<NearestQuery, 'kind' | 'service'>) =>
  kind === 'agent' || (kind === 'station' && service === 'reprocessing');

async function agentCandidates(
  { division, level }: NearestQuery,
  model: StarMapModel
): Promise<NearestCandidate[]> {
  const [agents, stations, corporations] = await Promise.all([
    loadAgents(),
    loadNpcStations(),
    loadNpcCorporations(),
  ]);
  const stationById = new Map(stations.map((s) => [s.id, s]));
  const divisionId = AGENT_DIVISIONS[division];
  return agents.agents.flatMap((agent) => {
    const station = stationById.get(agent.stationId);
    const system = station && model.byId.get(station.systemId);
    if (agent.divisionId !== divisionId || agent.level !== level || !system) return [];
    return [
      {
        systemId: system.id,
        name: system.name,
        group: agent.id,
        ref: agent.id,
        detail: i18n.t('travel.starMap.nearest.agentDetail', {
          agent: agent.name,
          corporation:
            corporations.corporationById(agent.corporationId)?.name ?? `#${agent.corporationId}`,
          station: station.name,
        }),
      },
    ];
  });
}

async function candidatesFor(
  query: NearestQuery,
  model: StarMapModel
): Promise<NearestCandidate[]> {
  const { kind, service } = query;
  const at = (systemId: number, extra?: Omit<NearestCandidate, 'systemId' | 'name'>) => {
    const system = model.byId.get(systemId);
    return system ? [{ systemId, name: system.name, ...extra }] : [];
  };
  switch (kind) {
    case 'hub':
      return TRADE_HUBS.flatMap((hub) => at(hub.systemId));
    case 'highsec':
      return model.systems
        .filter((s) => securityBand(s.security) === 'highsec')
        .map((s) => ({ systemId: s.id, name: s.name }));
    case 'station': {
      const [data, stations] = await Promise.all([loadStationServices(), loadNpcStations()]);
      const names = new Map(stations.map((s) => [s.id, s.name]));
      return stationsWithService(data, service).flatMap((s) =>
        at(s.systemId, { detail: names.get(s.stationId), ref: s.stationId })
      );
    }
    case 'incursion': {
      const feed = await loadIncursions();
      if (!feed) throw new Error('Incursions could not load');
      return feed.entries.flatMap((e) =>
        e.infested_solar_systems.flatMap((id) => at(id, { group: e.constellation_id }))
      );
    }
    case 'hole': {
      const now = Date.now();
      const holes = await loadTheraConnections(now);
      if (holes.kind !== 'ok') throw new Error('EVE-Scout is unavailable');
      return holes.connections.filter((c) => c.expiresAt > now).flatMap((c) => at(c.exitSystemId));
    }
    case 'agent':
      return agentCandidates(query, model);
    case 'fw': {
      const { values } = await loadFwSystems();
      return [...values].flatMap(([id, state]) =>
        fwMatches(state, query.fw) ? at(id, { detail: fwFigureText(state) }) : []
      );
    }
  }
}

export async function loadNearest(
  query: NearestQuery,
  originId: number,
  basis: Pick<JumpBasis, 'rules' | 'network'>,
  model: StarMapModel
): Promise<NearestResult[]> {
  const [distances, candidates] = await Promise.all([
    localJumpDistances(originId, basis.rules, basis.network),
    candidatesFor(query, model),
  ]);
  if (distances.kind !== 'known') throw new Error('The jump graph could not load');
  const ranked = rankNearest(distances.jumps, candidates);
  if (!nearestUsesCharacter(query) || query.characterId === null) return ranked;
  const refs = ranked.flatMap((place) => place.ref ?? []);
  if (query.kind === 'agent') {
    const marks = await loadAgentAccessMarks(query.characterId, refs);
    return ranked.map((place) => {
      const access = place.ref === undefined ? undefined : marks.get(place.ref);
      return access ? { ...place, access } : place;
    });
  }
  const taxes = await loadReprocessingTaxMarks(query.characterId, refs).catch(
    () => new Map<number, number>()
  );
  return ranked.map((place) => {
    const taxPct = place.ref === undefined ? undefined : taxes.get(place.ref);
    return taxPct === undefined ? place : { ...place, taxPct };
  });
}
