import { INDUSTRY_ACTIVITY, PRODUCTION_ACTIVITY_IDS } from '@/engine/industry/types';
import type { IndustryJob } from '@/esi/endpoints';

export function isDeliveredJob(job: Pick<IndustryJob, 'status'>): boolean {
  return job.status === 'delivered';
}

export function isOpenJob(job: Pick<IndustryJob, 'status'>): boolean {
  return job.status === 'active' || job.status === 'paused' || job.status === 'ready';
}

export function mergeJobHistory(
  stored: readonly IndustryJob[],
  fetched: readonly IndustryJob[]
): { jobs: IndustryJob[]; changed: boolean } {
  const byId = new Map<number, IndustryJob>(stored.map((job) => [job.job_id, job]));
  let changed = false;
  for (const job of fetched) {
    const was = byId.get(job.job_id);
    if (isDeliveredJob(job)) {
      changed ||= was === undefined || JSON.stringify(was) !== JSON.stringify(job);
      byId.set(job.job_id, job);
    } else if (!isOpenJob(job) && was !== undefined) {
      changed = true;
      byId.delete(job.job_id);
    }
  }
  const jobs = [...byId.values()].sort((a, b) => Date.parse(b.end_date) - Date.parse(a.end_date));
  return { jobs, changed };
}

export interface LoggedRunRef {
  id: string;
  characterId: number;
  buildPlanId: string;
  productTypeID: number;
  loggedAt: number;
  sourceJobId?: number;
  inventionJobIds?: readonly number[];
}

export type HistoryJobState =
  { kind: 'unlogged' } | { kind: 'logged'; buildPlanId: string; runId: string };

export type HistoryJob = Pick<IndustryJob, 'job_id' | 'end_date' | 'product_type_id'> & {
  characterId: number;
};

export function classifyHistoryJobs(
  jobs: readonly HistoryJob[],
  runs: readonly LoggedRunRef[]
): Map<number, HistoryJobState> {
  const states = new Map<number, HistoryJobState>();
  const used = new Set<string>();

  const exact = new Map<number, LoggedRunRef>();
  for (const r of runs) {
    for (const jobId of [r.sourceJobId, ...(r.inventionJobIds ?? [])]) {
      if (jobId !== undefined && !exact.has(jobId)) exact.set(jobId, r);
    }
  }
  for (const j of jobs) {
    const r = exact.get(j.job_id);
    if (r) {
      used.add(r.id);
      states.set(j.job_id, { kind: 'logged', buildPlanId: r.buildPlanId, runId: r.id });
    }
  }

  const loose = runs
    .filter((r) => r.sourceJobId === undefined && r.inventionJobIds === undefined)
    .sort((a, b) => a.loggedAt - b.loggedAt);
  const oldestFirst = [...jobs].sort((a, b) => Date.parse(a.end_date) - Date.parse(b.end_date));
  for (const j of oldestFirst) {
    if (states.has(j.job_id)) continue;
    const endMs = Date.parse(j.end_date);
    const match =
      j.product_type_id === undefined
        ? undefined
        : loose.find(
            (r) =>
              !used.has(r.id) &&
              r.characterId === j.characterId &&
              r.productTypeID === j.product_type_id &&
              r.loggedAt >= endMs
          );
    if (match) {
      used.add(match.id);
      states.set(j.job_id, { kind: 'logged', buildPlanId: match.buildPlanId, runId: match.id });
    } else {
      states.set(j.job_id, { kind: 'unlogged' });
    }
  }
  return states;
}

export function inventionOutcome(
  job: Pick<IndustryJob, 'activity_id' | 'runs' | 'successful_runs'>
): { succeeded: number; runs: number } | null {
  if (job.activity_id !== INDUSTRY_ACTIVITY.invention || typeof job.successful_runs !== 'number')
    return null;
  return { succeeded: job.successful_runs, runs: job.runs };
}

export function isInventionJobFor(
  job: Pick<IndustryJob, 'activity_id' | 'product_type_id' | 'status'>,
  inventedTypeId: number
): boolean {
  return (
    job.activity_id === INDUSTRY_ACTIVITY.invention &&
    job.product_type_id === inventedTypeId &&
    isDeliveredJob(job)
  );
}

export function isLoggableHistoryJob(
  job: Pick<IndustryJob, 'activity_id' | 'product_type_id'>
): boolean {
  return PRODUCTION_ACTIVITY_IDS.has(job.activity_id) && job.product_type_id !== undefined;
}

type DeliveryJob = Pick<IndustryJob, 'job_id' | 'activity_id' | 'product_type_id' | 'status'> & {
  blueprint_type_id: number;
};

export function unloggedDeliveries<J extends DeliveryJob>(
  jobs: readonly J[],
  states: ReadonlyMap<number, HistoryJobState>,
  options: {
    blueprintTypeId?: number;
    inventedTypeId?: number;
    dismissedJobIds?: ReadonlySet<number>;
  } = {}
): J[] {
  const { blueprintTypeId, inventedTypeId } = options;
  return jobs.filter(
    (job) =>
      (inventedTypeId !== undefined
        ? isInventionJobFor(job, inventedTypeId)
        : isLoggableHistoryJob(job) &&
          (blueprintTypeId === undefined || job.blueprint_type_id === blueprintTypeId)) &&
      states.get(job.job_id)?.kind !== 'logged' &&
      !options.dismissedJobIds?.has(job.job_id)
  );
}

export function countUnloggedDeliveries(
  ...args: Parameters<typeof unloggedDeliveries<DeliveryJob>>
): number {
  return unloggedDeliveries(...args).length;
}
