import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCharacterIdsWithScopes } from '@/app/characterIdsWithScopes';
import { db } from '@/db';
import type { CorpManufactureProject } from '@/engine/corpProjects/corpProjects';
import { scopesForGroup } from '@/esi/scopes';
import { anyFromCache, oldestFetchedAt } from '@/features/assets/assetReads';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadCorpManufactureProjects } from './corpProjectsData';

export interface CharacterCorpProjects {
  characterId: number;
  corporationId: number;
  projects: CorpManufactureProject[];
}

export interface CorpProjectsAge {
  fetchedAt: Date;
  fromCache: boolean;
}

interface CorpProjectsRead {
  entries: CharacterCorpProjects[];
  age: CorpProjectsAge | null;
  partlyFailed: boolean;
}

export interface CorpProjectsState {
  entries: CharacterCorpProjects[];
  loading: boolean;
  failed: boolean;
  age: CorpProjectsAge | null;
  retry: () => void;
}

const NO_ENTRIES: CharacterCorpProjects[] = [];

const PROJECT_SCOPES = scopesForGroup('corpProjects');

export function useCorpProjects(characterIds: readonly number[]): CorpProjectsState {
  const granted = useCharacterIdsWithScopes(PROJECT_SCOPES, characterIds);
  const idsKey = characterIds.join(',');
  const corporations = useLiveQuery(async () => {
    const records = await db.characters.bulkGet([...characterIds]);
    return new Map(
      records.flatMap((record) =>
        record?.corporationId === undefined ? [] : [[record.characterId, record.corporationId]]
      )
    );
  }, [idsKey]);

  const eligible =
    granted === undefined || corporations === undefined
      ? undefined
      : characterIds.flatMap((characterId) => {
          const corporationId = corporations.get(characterId);
          return granted.has(characterId) && corporationId !== undefined
            ? [{ characterId, corporationId }]
            : [];
        });
  const eligibleKey = eligible?.map((e) => `${e.characterId}:${e.corporationId}`).join(',');

  const load = useCallback(async (): Promise<CorpProjectsRead> => {
    const pairs =
      eligibleKey === undefined || eligibleKey === ''
        ? []
        : eligibleKey.split(',').map((pair) => pair.split(':').map(Number));
    const results = await Promise.all(
      pairs.map(async ([characterId, corporationId]) => {
        try {
          const read = await loadCorpManufactureProjects(characterId!, corporationId!);
          return { characterId: characterId!, corporationId: corporationId!, ...read };
        } catch {
          return {
            characterId: characterId!,
            corporationId: corporationId!,
            cached: null,
            fetchFailed: true,
          };
        }
      })
    );
    const ok = results.flatMap((r) => (r.cached ? [{ ...r, cached: r.cached }] : []));
    const failedCount = results.filter((r) => r.fetchFailed).length;
    if (failedCount > 0 && ok.length === 0) throw new Error('corp projects read failed');
    return {
      entries: ok.flatMap(({ characterId, corporationId, cached }) =>
        cached.data.length > 0 ? [{ characterId, corporationId, projects: cached.data }] : []
      ),
      age:
        ok.length === 0 ? null : { fetchedAt: oldestFetchedAt(ok)!, fromCache: anyFromCache(ok) },
      partlyFailed: failedCount > 0,
    };
  }, [eligibleKey]);
  const result = useKeyedLoad(eligibleKey ?? null, load);

  return {
    entries: result.status === 'ready' ? result.data.entries : NO_ENTRIES,
    loading: result.status === 'idle' || result.status === 'loading',
    failed:
      result.status === 'failed' ||
      (result.status === 'ready' && result.data.partlyFailed && result.data.entries.length === 0),
    age: result.status === 'ready' ? result.data.age : null,
    retry: result.retry,
  };
}
