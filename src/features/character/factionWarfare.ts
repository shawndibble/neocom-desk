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
  status: FwCharacterStatus;
  stats: FwStats | null;
  fetchedAtMs: number | null;
  fromCache: boolean;
}

const noStats = (status: FwCharacterStatus): CharacterRead => ({
  status,
  stats: null,
  fetchedAtMs: null,
  fromCache: false,
});

const isGranted = (scopes: ReadonlyMap<number, ReadonlySet<string>>, characterId: number) =>
  scopes.get(characterId)?.has(FW_SCOPE) ?? false;

async function readCharacter(characterId: number, granted: boolean): Promise<CharacterRead> {
  if (!granted) return noStats('needsPermission');
  const { fetchLive, conditional } = conditionalFetch((options) =>
    getCharacterFwStats(characterId, options)
  );
  try {
    const { cached, needsReauth } = await loadWithCacheStatus(characterId, 'fwStats', fetchLive, {
      conditional,
      reportFetchFailure: true,
      authFailureEndpoint: 'getCharacterFwStats',
    });
    if (cached === null) return noStats(needsReauth ? 'needsPermission' : 'failed');
    const stats = parseFwStats(cached.data);
    return {
      status: stats === null ? 'notEnlisted' : 'enlisted',
      stats,
      fetchedAtMs: cached.fetchedAt.getTime(),
      fromCache: cached.fromCache,
    };
  } catch {
    return noStats('failed');
  }
}

export async function loadFwStats(characterId: number): Promise<FwStats | null> {
  const scopes = await loadGrantedScopesByCharacter();
  return (await readCharacter(characterId, isGranted(scopes, characterId))).stats;
}

export async function loadFactionWarfareWidget(): Promise<FactionWarfareWidgetData> {
  const [stored, scopes] = await Promise.all([
    db.characters.toArray(),
    loadGrantedScopesByCharacter(),
  ]);
  const reads: (CharacterRead & { characterId: number; name: string })[] = [];
  const indexed = stored.map((character, index) => ({ character, index }));
  await mapWithConcurrencyLimit(indexed, ESI_FANOUT_CONCURRENCY, async ({ character, index }) => {
    const { characterId, name } = character;
    reads[index] = {
      characterId,
      name,
      ...(await readCharacter(characterId, isGranted(scopes, characterId))),
    };
  });
  const enlisted = reads.filter((read) => read.stats !== null);
  const factionNames = await resolveNames([
    ...new Set(enlisted.map((read) => read.stats!.factionId)),
  ]).catch(() => new Map<number, string>());
  const stamps = reads.flatMap((read) => (read.fetchedAtMs === null ? [] : [read.fetchedAtMs]));
  return {
    characters: reads.map(({ characterId, name, status }) => ({ characterId, name, status })),
    rows: enlisted.map((read) => ({
      ...read.stats!,
      key: String(read.characterId),
      characterId: read.characterId,
      characterName: read.name,
      factionName: factionNames.get(read.stats!.factionId) ?? null,
    })),
    fetchedAt: stamps.length === 0 ? null : new Date(Math.min(...stamps)),
    fromCache: reads.some((read) => read.fromCache),
  };
}
