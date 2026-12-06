import { describe, expect, it } from 'vitest';
import type { IndustryJob } from '@/esi/endpoints';
import {
  inventionRunFields,
  inventionRunInput,
  inventionRunSeed,
  rollupInventionRuns,
  validateInventionRunInput,
} from './inventionRunLog';

function job(overrides: Partial<IndustryJob> = {}): IndustryJob {
  return {
    job_id: 1,
    activity_id: 8,
    blueprint_type_id: 100,
    facility_id: 1,
    station_id: 1,
    runs: 1,
    start_date: '2026-12-01T10:00:00Z',
    end_date: '2026-12-01T12:00:00Z',
    status: 'delivered',
    product_type_id: 900,
    successful_runs: 0,
    cost: 0,
    ...overrides,
  };
}

const model = {
  attempts: 4,
  copyFirst: false,
  using: { runs: 10, decryptorTypeID: null },
  inputs: [
    { quantity: 8, unitPrice: 100_000 },
    { quantity: 4, unitPrice: null },
  ],
  jobs: [{ kind: 'invention' as const, feeEach: 50_000 }],
};

describe('inventionRunSeed', () => {
  it('sums attempts, successes and invention fees over the picked jobs', () => {
    const seed = inventionRunSeed(
      [
        job({ job_id: 1, runs: 2, successful_runs: 1, cost: 30_000 }),
        job({ job_id: 2, runs: 3, successful_runs: 2, cost: 45_000 }),
      ],
      model
    );
    expect(seed).toMatchObject({
      attempts: 5,
      succeeded: 3,
      jobFee: 75_000,
      runsPerCopy: 10,
      decryptorTypeID: null,
      jobIds: [1, 2],
    });
  });

  it('prices the inputs per attempt at the plan prices, unpriced inputs as zero', () => {
    const seed = inventionRunSeed([job({ runs: 3 })], model);
    expect(seed.materialCost).toBe(3 * 2 * 100_000);
  });

  it('adds the plan copy-fee estimate per attempt when the plan copies first', () => {
    const seed = inventionRunSeed([job({ runs: 2, cost: 10_000 })], {
      ...model,
      copyFirst: true,
      jobs: [...model.jobs, { kind: 'copy' as const, feeEach: 4_000 }],
    });
    expect(seed.jobFee).toBe(10_000 + 2 * 4_000);
  });

  it('counts a job without a result as attempts with no successes', () => {
    const seed = inventionRunSeed([job({ runs: 2, successful_runs: undefined })], model);
    expect(seed).toMatchObject({ attempts: 2, succeeded: 0 });
  });

  it('starts blank with no jobs and no model', () => {
    expect(inventionRunSeed([], null)).toEqual({
      attempts: 0,
      succeeded: 0,
      runsPerCopy: 0,
      materialCost: 0,
      jobFee: 0,
      decryptorTypeID: null,
      jobIds: [],
    });
  });
});

describe('rollupInventionRuns', () => {
  const run = (attempts: number, quantity: number, totalCost: number) => ({
    quantity,
    totalCost,
    invention: { attempts, runsPerCopy: 10, decryptorTypeID: null },
  });

  it('adds attempts, successes and spend; per copy is spend over successes', () => {
    expect(rollupInventionRuns([run(5, 2, 10e6), run(5, 3, 15e6)])).toEqual({
      count: 2,
      attempts: 10,
      succeeded: 5,
      spent: 25e6,
      rate: 0.5,
      perCopy: 5e6,
    });
  });

  it('has no rate or per copy before anything succeeds or is attempted', () => {
    expect(rollupInventionRuns([run(3, 0, 9e6)])).toMatchObject({ rate: 0, perCopy: null });
    expect(rollupInventionRuns([])).toMatchObject({ rate: null, perCopy: null });
  });
});

describe('validateInventionRunInput', () => {
  const valid = {
    attempts: 5,
    succeeded: 2,
    runsPerCopy: 10,
    materialCost: 1e6,
    jobFee: 0,
    went: 'sold' as const,
    soldCount: 2,
    soldPrice: 5e6,
  };

  it('accepts a whole batch with zero successes', () => {
    expect(validateInventionRunInput(valid)).toEqual({});
    expect(validateInventionRunInput({ ...valid, succeeded: 0, soldCount: 0 })).toEqual({});
  });

  it('needs attempts, successes within them, runs per copy and some cost', () => {
    expect(
      validateInventionRunInput({
        ...valid,
        attempts: 0,
        succeeded: 3,
        runsPerCopy: 0,
        materialCost: 0,
      })
    ).toEqual({ attempts: true, succeeded: true, runsPerCopy: true, cost: true });
  });

  it('cannot sell more copies than succeeded', () => {
    expect(validateInventionRunInput({ ...valid, soldCount: 3 })).toEqual({ sold: true });
    expect(validateInventionRunInput({ ...valid, went: 'kept', soldCount: 3 })).toEqual({});
  });
});

describe('inventionRunFields', () => {
  const input = {
    attempts: 5,
    succeeded: 2,
    runsPerCopy: 10,
    materialCost: 3e6,
    jobFee: 1e6,
    went: 'kept' as const,
    soldCount: 1,
    soldPrice: 9e6,
  };

  it('stores successes as the quantity and keeps the decryptor and job ids', () => {
    expect(inventionRunFields(input, { decryptorTypeID: 34201, jobIds: [1, 2] })).toEqual({
      quantity: 2,
      materialCost: 3e6,
      jobFee: 1e6,
      totalCost: 4e6,
      invention: {
        attempts: 5,
        runsPerCopy: 10,
        decryptorTypeID: 34201,
        went: 'kept',
        jobIds: [1, 2],
      },
    });
  });

  it('keeps the sale only when the copies were sold, and round-trips', () => {
    const fields = inventionRunFields({ ...input, went: 'sold' }, { decryptorTypeID: null });
    expect(fields.invention).toMatchObject({ soldCount: 1, soldPrice: 9e6 });
    expect(inventionRunInput(fields)).toEqual({ ...input, went: 'sold' });
  });
});
