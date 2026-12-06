import { loadGrantedScopesByCharacter } from '@/app/grantedScopes';
import { db } from '@/db';
import { parseFwStats, type FwStats } from '@/engine/character/factionWarfare';
import { conditionalFetch, loadWithCacheStatus } from '@/esi/cache';
import { getCharacterFwStats } from '@/esi/endpoints';
import { ESI_REGISTRY } from '@/esi/registry';
import { resolveNames } from '@/features/character/names';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';

export const FW_SCOPE = ESI_REGISTRY.getCharacterFwStats.scope;

export type FwCharacterStatus = 'enlisted' | 'notEnlisted' | 'needsPermission' | 'failed';

export interface FwWidgetCharacter {
  characterId: number;
  name: string;
  status: FwCharacterStatus;
}

export interface FwWidgetRow extends FwStats {
  key: string;
  characterId: number;
  characterName: string;
  factionName: string | null;
}

export interface FactionWarfareWidgetData {
  characters: FwWidgetCharacter[];
  rows: FwWidgetRow[];
  fetchedAt: Date | null;
  fromCache: boolean;
}

interface CharacterRead {
  character: FwWidgetCharacter;
  stats: FwStats | null;
  fetchedAtMs: number | null;
  fromCache: boolean;
}

async function readCharacter(
  characterId: number,
  name: string,
  granted: boolean
): Promise<CharacterRead> {
  const base = { characterId, name };
  if (!granted) {
    return {
      character: { ...base, status: 'needsPermission' },
      stats: null,
      fetchedAtMs: null,
      fromCache: false,
    };
  }
  const { fetchLive, conditional } = conditionalFetch((options) =>
    getCharacterFwStats(characterId, options)
  );
  try {
    const { cached, needsReauth } = await loadWithCacheStatus(characterId, 'fwStats', fetchLive, {
      conditional,
      reportFetchFailure: true,
      authFailureEndpoint: 'getCharacterFwStats',
    });
    if (cached === null) {
      return {
        character: { ...base, status: needsReauth ? 'needsPermission' : 'failed' },
        stats: null,
        fetchedAtMs: null,
        fromCache: false,
      };
    }
    const stats = parseFwStats(cached.data);
    return {
      character: { ...base, status: stats === null ? 'notEnlisted' : 'enlisted' },
      stats,
      fetchedAtMs: cached.fetchedAt.getTime(),
      fromCache: cached.fromCache,
    };
  } catch {
    return {
      character: { ...base, status: 'failed' },
      stats: null,
      fetchedAtMs: null,
      fromCache: false,
    };
  }
}

export async function loadFwStats(characterId: number): Promise<FwStats | null> {
  const scopes = await loadGrantedScopesByCharacter();
  const granted = scopes.get(characterId)?.has(FW_SCOPE) ?? false;
  return (await readCharacter(characterId, '', granted)).stats;
}

export async function loadFactionWarfareWidget(): Promise<FactionWarfareWidgetData> {
  const [stored, scopes] = await Promise.all([
    db.characters.toArray(),
    loadGrantedScopesByCharacter(),
  ]);
  const reads: CharacterRead[] = [];
  const indexed = stored.map((character, index) => ({ character, index }));
  await mapWithConcurrencyLimit(indexed, ESI_FANOUT_CONCURRENCY, async ({ character, index }) => {
    reads[index] = await readCharacter(
      character.characterId,
      character.name,
      scopes.get(character.characterId)?.has(FW_SCOPE) ?? false
    );
  });
  const enlisted = reads.filter((read) => read.stats !== null);
  const factionNames = await resolveNames([
    ...new Set(enlisted.map((read) => read.stats!.factionId)),
  ]).catch(() => new Map<number, string>());
  const stamps = reads.flatMap((read) => (read.fetchedAtMs === null ? [] : [read.fetchedAtMs]));
  return {
    characters: reads.map((read) => read.character),
    rows: enlisted.map((read) => ({
      ...read.stats!,
      key: String(read.character.characterId),
      characterId: read.character.characterId,
      characterName: read.character.name,
      factionName: factionNames.get(read.stats!.factionId) ?? null,
    })),
    fetchedAt: stamps.length === 0 ? null : new Date(Math.min(...stamps)),
    fromCache: reads.some((read) => read.fromCache),
  };
}
