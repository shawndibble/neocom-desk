import type { CharacterStandingEntry } from '@/engine/market/standings';
import {
  agentAccess,
  asAgentLevel,
  type AgentAccess,
  type SocialSkillLevels,
  type StandingChain,
} from '@/engine/standings';
import { loadCharacterStandingsResult } from '@/features/character/standings';
import { loadAgents, type NpcAgent } from '@/sde/agents';
import { buildChain } from './buildChain';
import { loadCorporationFactions } from './corporationFactions';
import { loadStandingSkills } from './standingSkills';

export interface AgentChain {
  agent: NpcAgent;
  chain: StandingChain;
}

export async function chainForAgent(
  standings: readonly CharacterStandingEntry[],
  agentId: number,
  skills: SocialSkillLevels
): Promise<AgentChain | null> {
  const [agents, corporationFactions] = await Promise.all([
    loadAgents(),
    loadCorporationFactions(),
  ]);
  const agent = agents.agentById(agentId);
  if (!agent) return null;
  const target = { kind: 'agent', id: agent.id, corporationId: agent.corporationId } as const;
  return { agent, chain: buildChain(target, standings, corporationFactions, skills) };
}

export interface KnownAgent {
  agent: NpcAgent;
  divisionName: string | undefined;
  base: number;
  effective: number;
  hasStanding: boolean;
  chain: StandingChain;
}

export async function agentsOfCorporation(
  corporationId: number,
  standings: readonly CharacterStandingEntry[],
  skills: SocialSkillLevels
): Promise<KnownAgent[]> {
  const [agents, corporationFactions] = await Promise.all([
    loadAgents(),
    loadCorporationFactions(),
  ]);
  const known = agents.agentsByCorporation(corporationId).map((agent): KnownAgent => {
    const target = { kind: 'agent', id: agent.id, corporationId } as const;
    const chain = buildChain(target, standings, corporationFactions, skills);
    const { base, effective } = chain.links.at(-1)!;
    return {
      agent,
      divisionName: agents.divisionName(agent.divisionId),
      base,
      effective,
      hasStanding: standings.some((entry) => entry.from_id === agent.id),
      chain,
    };
  });
  return known.sort((a, b) => b.effective - a.effective || a.agent.id - b.agent.id);
}

export type AgentAccessMark = Pick<AgentAccess, 'open' | 'needs'>;

export async function loadAgentAccessMarks(
  characterId: number,
  agentIds: readonly number[]
): Promise<Map<number, AgentAccessMark>> {
  const marks = new Map<number, AgentAccessMark>();
  const [result, skills] = await Promise.all([
    loadCharacterStandingsResult(characterId).catch(() => null),
    loadStandingSkills(characterId).catch(() => null),
  ]);
  if (!result?.available || !skills) return marks;
  const [agents, corporationFactions] = await Promise.all([
    loadAgents(),
    loadCorporationFactions(),
  ]);
  for (const agentId of agentIds) {
    const agent = agents.agentById(agentId);
    const level = agent && asAgentLevel(agent.level);
    if (!level) continue;
    const target = { kind: 'agent', id: agent.id, corporationId: agent.corporationId } as const;
    const chain = buildChain(target, result.entries, corporationFactions, skills.social);
    const { open, needs } = agentAccess(chain, level);
    marks.set(agentId, { open, needs });
  }
  return marks;
}
