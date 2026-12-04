import type { IndustryJob } from '@/esi/endpoints';
import { loadAccountCorpIndustryJobs } from './corpJobs';
import { isOpenJob } from './jobHistory';
import { loadAllCharactersIndustryJobs } from './jobs';

interface BusyJob {
  blueprint_id?: number;
  end_date: string;
  status: IndustryJob['status'];
}

export type BusyBlueprintEnds = ReadonlyMap<number, number>;

export function busyBlueprintEnds(jobs: Iterable<BusyJob>): BusyBlueprintEnds {
  const ends = new Map<number, number>();
  for (const job of jobs) {
    if (job.blueprint_id === undefined || !isOpenJob(job)) continue;
    const end = Date.parse(job.end_date);
    if (end > (ends.get(job.blueprint_id) ?? -Infinity)) ends.set(job.blueprint_id, end);
  }
  return ends;
}

export async function loadBusyBlueprintEnds(): Promise<BusyBlueprintEnds> {
  const [characters, corp] = await Promise.all([
    loadAllCharactersIndustryJobs(),
    loadAccountCorpIndustryJobs(),
  ]);
  return busyBlueprintEnds([
    ...characters.entries.flatMap((entry) => entry.result.cached?.data ?? []),
    ...corp.jobs,
  ]);
}
