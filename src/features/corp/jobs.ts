import { conditionalPagedFetch } from '@/esi/cache';
import { getCorporationIndustryJobs, type CorporationIndustryJob } from '@/esi/endpoints';
import type { StatusResult } from '@/esi/cache';
import { loadCorpPaginatedWithCacheStatus } from './corpRead';

const KEY = 'industryJobs';
const COMPLETED_KEY = 'industryJobsCompleted';

export type CorpJobsLoadResult = StatusResult<CorporationIndustryJob[]>;

function loadJobs(
  characterId: number,
  corporationId: number,
  key: string,
  includeCompleted: boolean
): Promise<CorpJobsLoadResult> {
  const { fetchLive, conditional } = conditionalPagedFetch((options) =>
    getCorporationIndustryJobs(characterId, corporationId, { ...options, includeCompleted })
  );
  return loadCorpPaginatedWithCacheStatus(characterId, corporationId, key, fetchLive, {
    conditional,
  });
}

export function loadCorporationIndustryJobs(
  characterId: number,
  corporationId: number
): Promise<CorpJobsLoadResult> {
  return loadJobs(characterId, corporationId, KEY, false);
}

export function loadCorporationIndustryJobsWithCompleted(
  characterId: number,
  corporationId: number
): Promise<CorpJobsLoadResult> {
  return loadJobs(characterId, corporationId, COMPLETED_KEY, true);
}
