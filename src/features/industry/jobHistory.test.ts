import { describe, it, expect } from 'vitest';
import type { IndustryJob } from '@/esi/endpoints';
import {
  isDeliveredJob,
  isOpenJob,
  mergeJobHistory,
  classifyHistoryJobs,
  countUnloggedDeliveries,
  inventionOutcome,
  isInventionJobFor,
  type LoggedRunRef,
} from './jobHistory';

function job(overrides: Partial<IndustryJob> = {}): IndustryJob {
  return {
    job_id: 1,
    activity_id: 1,
    blueprint_type_id: 638,
    facility_id: 1,
    station_id: 1,
    runs: 1,
    start_date: '2026-08-29T10:00:00Z',
    end_date: '2026-08-29T12:00:00Z',
    status: 'delivered',
    product_type_id: 587,
    ...overrides,
  };
}

function run(overrides: Partial<LoggedRunRef> = {}): LoggedRunRef {
  return {
    id: 'r1',
    characterId: 7,
    buildPlanId: 'plan-1',
    productTypeID: 587,
    loggedAt: Date.parse('2026-08-30T00:00:00Z'),
    ...overrides,
  };
}

describe('status helpers', () => {
  it('delivered is history; active/paused/ready stay open; cancelled/reverted are neither', () => {
    expect(isDeliveredJob(job({ status: 'delivered' }))).toBe(true);
    expect(isDeliveredJob(job({ status: 'ready' }))).toBe(false);
    for (const status of ['active', 'paused', 'ready'] as const) {
      expect(isOpenJob(job({ status }))).toBe(true);
    }
    for (const status of ['delivered', 'cancelled', 'reverted'] as const) {
      expect(isOpenJob(job({ status }))).toBe(false);
    }
  });
});

describe('mergeJobHistory', () => {
  it('keeps stored delivered jobs ESI no longer returns', () => {
    const { jobs: merged } = mergeJobHistory([job({ job_id: 1 })], [job({ job_id: 2 })]);
    expect(merged.map((j) => j.job_id).sort()).toEqual([1, 2]);
  });

  it('dedupes by job_id, the fetched copy winning', () => {
    const { jobs: merged } = mergeJobHistory(
      [job({ job_id: 1, runs: 1 })],
      [job({ job_id: 1, runs: 5 })]
    );
    expect(merged).toHaveLength(1);
    expect(merged[0].runs).toBe(5);
  });

  it('stores only delivered jobs from the fetch', () => {
    const { jobs: merged } = mergeJobHistory(
      [],
      [
        job({ job_id: 1, status: 'active' }),
        job({ job_id: 2, status: 'ready' }),
        job({ job_id: 3, status: 'cancelled' }),
        job({ job_id: 4, status: 'reverted' }),
        job({ job_id: 5, status: 'delivered' }),
      ]
    );
    expect(merged.map((j) => j.job_id)).toEqual([5]);
  });

  it('drops a stored job a later fetch reports as reverted or cancelled', () => {
    const { jobs: merged } = mergeJobHistory(
      [job({ job_id: 1 })],
      [job({ job_id: 1, status: 'reverted' })]
    );
    expect(merged).toEqual([]);
  });

  it('orders newest end_date first', () => {
    const { jobs: merged } = mergeJobHistory(
      [job({ job_id: 1, end_date: '2026-08-01T00:00:00Z' })],
      [job({ job_id: 2, end_date: '2026-09-01T00:00:00Z' })]
    );
    expect(merged.map((j) => j.job_id)).toEqual([2, 1]);
  });

  it('reports no change when the fetch only repeats what is stored', () => {
    const stored = [job({ job_id: 1 }), job({ job_id: 2, end_date: '2026-08-01T00:00:00Z' })];
    const fetched = [job({ job_id: 1 }), job({ job_id: 3, status: 'active' })];
    expect(mergeJobHistory(stored, fetched).changed).toBe(false);
  });

  it('reports a change for a new delivery, a dropped job or a changed field', () => {
    const stored = [job({ job_id: 1, runs: 5 })];
    expect(mergeJobHistory(stored, [job({ job_id: 2 })]).changed).toBe(true);
    expect(mergeJobHistory(stored, [job({ job_id: 1, status: 'cancelled' })]).changed).toBe(true);
    expect(mergeJobHistory(stored, [job({ job_id: 1, runs: 5, successful_runs: 3 })]).changed).toBe(
      true
    );
    expect(mergeJobHistory([], []).changed).toBe(false);
  });
});

describe('classifyHistoryJobs', () => {
  const jobs = [
    { ...job({ job_id: 10, end_date: '2026-08-29T12:00:00Z' }), characterId: 7 },
    { ...job({ job_id: 11, end_date: '2026-08-29T13:00:00Z' }), characterId: 7 },
  ];

  it('marks a job logged when a run carries its id', () => {
    const states = classifyHistoryJobs(jobs, [run({ id: 'a', sourceJobId: 11 })]);
    expect(states.get(11)).toEqual({ kind: 'logged', buildPlanId: 'plan-1', runId: 'a' });
    expect(states.get(10)).toEqual({ kind: 'unlogged' });
  });

  it('falls back to character + product + loggedAt after the job ended, each run used once', () => {
    const states = classifyHistoryJobs(jobs, [run({ id: 'a' })]);
    expect(states.get(10)?.kind).toBe('logged');
    expect(states.get(11)?.kind).toBe('unlogged');
  });

  it('does not let the fallback steal a run an exact link already claims', () => {
    const states = classifyHistoryJobs(jobs, [run({ id: 'a', sourceJobId: 11 })]);
    expect(states.get(10)?.kind).toBe('unlogged');
  });

  it('ignores a run logged before the job ended', () => {
    const states = classifyHistoryJobs(jobs, [
      run({ id: 'a', loggedAt: Date.parse('2026-08-29T11:00:00Z') }),
    ]);
    expect(states.get(10)?.kind).toBe('unlogged');
  });

  it('ignores another character or another product', () => {
    const states = classifyHistoryJobs(jobs, [
      run({ id: 'a', characterId: 8 }),
      run({ id: 'b', productTypeID: 1 }),
    ]);
    expect(states.get(10)?.kind).toBe('unlogged');
  });

  it('treats a job with no product (research/copy) as unlogged-nothing: never claims a run', () => {
    const states = classifyHistoryJobs(
      [{ ...job({ job_id: 12, product_type_id: undefined }), characterId: 7 }],
      [run()]
    );
    expect(states.get(12)?.kind).toBe('unlogged');
  });
});

describe('countUnloggedDeliveries', () => {
  it('counts only loggable (manufacturing/reaction with a product) unlogged jobs', () => {
    const rows = [
      { ...job({ job_id: 1 }), characterId: 7 },
      { ...job({ job_id: 2, activity_id: 5, product_type_id: 9 }), characterId: 7 },
      { ...job({ job_id: 3, product_type_id: undefined }), characterId: 7 },
      { ...job({ job_id: 4 }), characterId: 7 },
    ];
    const states = classifyHistoryJobs(rows, [run({ sourceJobId: 4 })]);
    expect(countUnloggedDeliveries(rows, states)).toBe(1);
  });

  it('can be narrowed to one blueprint', () => {
    const rows = [
      { ...job({ job_id: 1, blueprint_type_id: 1 }), characterId: 7 },
      { ...job({ job_id: 2, blueprint_type_id: 2 }), characterId: 7 },
    ];
    const states = classifyHistoryJobs(rows, []);
    expect(countUnloggedDeliveries(rows, states, { blueprintTypeId: 2 })).toBe(1);
  });

  it('leaves out dismissed jobs, but a dismissed job that got logged is just logged', () => {
    const rows = [
      { ...job({ job_id: 1 }), characterId: 7 },
      { ...job({ job_id: 2 }), characterId: 7 },
      { ...job({ job_id: 3 }), characterId: 7 },
    ];
    const states = classifyHistoryJobs(rows, [run({ sourceJobId: 3 })]);
    expect(countUnloggedDeliveries(rows, states, { dismissedJobIds: new Set([2, 3]) })).toBe(1);
  });
});

describe('invention runs (Invention Plan)', () => {
  const inventionJobs = [
    {
      ...job({ job_id: 20, activity_id: 8, product_type_id: 900, successful_runs: 1 }),
      characterId: 7,
    },
    {
      ...job({ job_id: 21, activity_id: 8, product_type_id: 900, successful_runs: 0 }),
      characterId: 8,
    },
    {
      ...job({ job_id: 22, activity_id: 8, product_type_id: 900, successful_runs: 1 }),
      characterId: 7,
    },
  ];

  it('marks every job an invention run lists as logged by that run', () => {
    const states = classifyHistoryJobs(inventionJobs, [
      run({ id: 'inv', productTypeID: 900, inventionJobIds: [20, 21] }),
    ]);
    expect(states.get(20)).toEqual({ kind: 'logged', buildPlanId: 'plan-1', runId: 'inv' });
    expect(states.get(21)).toEqual({ kind: 'logged', buildPlanId: 'plan-1', runId: 'inv' });
    expect(states.get(22)?.kind).toBe('unlogged');
  });

  it('never loose-matches an invention run to a job it does not list', () => {
    const states = classifyHistoryJobs(inventionJobs, [
      run({ id: 'inv', productTypeID: 900, inventionJobIds: [] }),
    ]);
    expect(states.get(20)?.kind).toBe('unlogged');
  });

  it('matches delivered invention jobs by the blueprint they invent', () => {
    expect(isInventionJobFor(inventionJobs[0], 900)).toBe(true);
    expect(isInventionJobFor(inventionJobs[0], 901)).toBe(false);
    expect(isInventionJobFor(job({ activity_id: 1, product_type_id: 900 }), 900)).toBe(false);
    expect(
      isInventionJobFor(job({ activity_id: 8, product_type_id: 900, status: 'active' }), 900)
    ).toBe(false);
  });

  it('counts unlogged invention jobs for a T2 blueprint, not jobs built from it', () => {
    const rows = [
      ...inventionJobs,
      { ...job({ job_id: 30, activity_id: 1, blueprint_type_id: 900 }), characterId: 7 },
    ];
    const states = classifyHistoryJobs(rows, [
      run({ id: 'inv', productTypeID: 900, inventionJobIds: [20] }),
    ]);
    expect(countUnloggedDeliveries(rows, states, { inventedTypeId: 900 })).toBe(2);
    expect(
      countUnloggedDeliveries(rows, states, { inventedTypeId: 900, dismissedJobIds: new Set([21]) })
    ).toBe(1);
  });
});

describe('inventionOutcome (#6166)', () => {
  it('reads successes out of runs for an invention job', () => {
    expect(inventionOutcome(job({ activity_id: 8, runs: 5, successful_runs: 3 }))).toEqual({
      succeeded: 3,
      runs: 5,
    });
  });

  it('keeps zero successes as a result, not a missing one', () => {
    expect(inventionOutcome(job({ activity_id: 8, runs: 5, successful_runs: 0 }))).toEqual({
      succeeded: 0,
      runs: 5,
    });
  });

  it('is null when ESI left the field out', () => {
    expect(inventionOutcome(job({ activity_id: 8, runs: 5 }))).toBeNull();
  });

  it('is null for every other activity, even with the field', () => {
    expect(inventionOutcome(job({ activity_id: 1, runs: 5, successful_runs: 5 }))).toBeNull();
  });
});

describe('mergeJobHistory picks up successful_runs (#6166)', () => {
  it('replaces a stored copy without the field by a fetched copy with it', () => {
    const stored = [job({ job_id: 9, activity_id: 8, runs: 5 })];
    const fetched = [job({ job_id: 9, activity_id: 8, runs: 5, successful_runs: 2 })];
    expect(mergeJobHistory(stored, fetched).jobs[0].successful_runs).toBe(2);
  });
});
