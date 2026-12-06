import type { InventionCopiesWent, InventionRunDetails, ProductionRunRecord } from '@/db';
import type { IndustryJob } from '@/esi/endpoints';
import { inventionOutcome } from './jobHistory';
import type { InventionPlanModel } from './inventionPlanModel';

export interface InventionRunSeed {
  attempts: number;
  succeeded: number;
  runsPerCopy: number;
  materialCost: number;
  jobFee: number;
  decryptorTypeID: number | null;
  jobIds: number[];
}

type SeedModel = Pick<InventionPlanModel, 'attempts' | 'copyFirst'> & {
  using: Pick<InventionPlanModel['using'], 'runs' | 'decryptorTypeID'>;
  inputs: readonly Pick<InventionPlanModel['inputs'][number], 'quantity' | 'unitPrice'>[];
  jobs: readonly Pick<InventionPlanModel['jobs'][number], 'kind' | 'feeEach'>[];
};

function materialPerAttempt(model: SeedModel): number {
  if (model.attempts <= 0) return 0;
  return model.inputs.reduce(
    (sum, line) => sum + ((line.unitPrice ?? 0) * line.quantity) / model.attempts,
    0
  );
}

function copyFeePerAttempt(model: SeedModel): number {
  if (!model.copyFirst) return 0;
  return model.jobs.find((line) => line.kind === 'copy')?.feeEach ?? 0;
}

export function inventionRunSeed(
  jobs: readonly Pick<
    IndustryJob,
    'job_id' | 'activity_id' | 'runs' | 'successful_runs' | 'cost'
  >[],
  model: SeedModel | null
): InventionRunSeed {
  let attempts = 0;
  let succeeded = 0;
  let inventionFees = 0;
  for (const job of jobs) {
    attempts += job.runs;
    succeeded += inventionOutcome(job)?.succeeded ?? 0;
    inventionFees += job.cost ?? 0;
  }
  return {
    attempts,
    succeeded,
    runsPerCopy: model?.using.runs ?? 0,
    materialCost: model ? Math.round(materialPerAttempt(model) * attempts) : 0,
    jobFee: Math.round(inventionFees + (model ? copyFeePerAttempt(model) * attempts : 0)),
    decryptorTypeID: model?.using.decryptorTypeID ?? null,
    jobIds: jobs.map((job) => job.job_id),
  };
}

export interface InventionRunsRollup {
  count: number;
  attempts: number;
  succeeded: number;
  spent: number;
  rate: number | null;
  perCopy: number | null;
}

export function rollupInventionRuns(
  runs: readonly (Pick<ProductionRunRecord, 'quantity' | 'totalCost'> & {
    invention?: Pick<InventionRunDetails, 'attempts'>;
  })[]
): InventionRunsRollup {
  let attempts = 0;
  let succeeded = 0;
  let spent = 0;
  for (const run of runs) {
    attempts += run.invention?.attempts ?? 0;
    succeeded += run.quantity;
    spent += run.totalCost;
  }
  return {
    count: runs.length,
    attempts,
    succeeded,
    spent,
    rate: attempts > 0 ? succeeded / attempts : null,
    perCopy: succeeded > 0 ? spent / succeeded : null,
  };
}

export interface InventionRunInput {
  attempts: number;
  succeeded: number;
  runsPerCopy: number;
  materialCost: number;
  jobFee: number;
  went?: InventionCopiesWent;
  soldCount?: number;
  soldPrice?: number;
}

export interface InventionRunInputErrors {
  attempts?: true;
  succeeded?: true;
  runsPerCopy?: true;
  cost?: true;
  sold?: true;
}

const isCount = (n: number) => Number.isInteger(n) && n >= 0;

export function validateInventionRunInput(input: InventionRunInput): InventionRunInputErrors {
  const errors: InventionRunInputErrors = {};
  if (!isCount(input.attempts) || input.attempts === 0) errors.attempts = true;
  if (!isCount(input.succeeded) || input.succeeded > input.attempts) errors.succeeded = true;
  if (!isCount(input.runsPerCopy) || input.runsPerCopy === 0) errors.runsPerCopy = true;
  if (input.materialCost <= 0 && input.jobFee <= 0) errors.cost = true;
  if (
    input.went === 'sold' &&
    (!isCount(input.soldCount ?? 0) || (input.soldCount ?? 0) > input.succeeded)
  )
    errors.sold = true;
  return errors;
}

export function inventionRunInput(
  run: Pick<ProductionRunRecord, 'quantity' | 'materialCost' | 'jobFee'> & {
    invention: InventionRunDetails;
  }
): InventionRunInput {
  const { attempts, runsPerCopy, went, soldCount, soldPrice } = run.invention;
  return {
    attempts,
    succeeded: run.quantity,
    runsPerCopy,
    materialCost: Math.round(run.materialCost),
    jobFee: Math.round(run.jobFee),
    went,
    soldCount,
    soldPrice,
  };
}

export function inventionRunFields(
  input: InventionRunInput,
  kept: Pick<InventionRunDetails, 'decryptorTypeID' | 'jobIds'>
): Pick<ProductionRunRecord, 'quantity' | 'materialCost' | 'jobFee' | 'totalCost'> & {
  invention: InventionRunDetails;
} {
  const sold = input.went === 'sold';
  return {
    quantity: input.succeeded,
    materialCost: input.materialCost,
    jobFee: input.jobFee,
    totalCost: input.materialCost + input.jobFee,
    invention: {
      attempts: input.attempts,
      runsPerCopy: input.runsPerCopy,
      decryptorTypeID: kept.decryptorTypeID,
      ...(input.went !== undefined && { went: input.went }),
      ...(sold && { soldCount: input.soldCount ?? 0, soldPrice: input.soldPrice ?? 0 }),
      ...(kept.jobIds !== undefined && { jobIds: kept.jobIds }),
    },
  };
}
