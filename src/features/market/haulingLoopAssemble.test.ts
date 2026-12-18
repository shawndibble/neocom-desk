import { describe, expect, it } from 'vitest';
import type { CargoHold } from '@/engine/market/cargoHolds';
import { editLines, type CarryLine } from '@/engine/market/haulingCarry';
import { HOME, loopPath } from '@/engine/market/haulingLoop';
import { DAILY_JOB_HUBS } from '@/market/hubs';
import type { HaulingScan, HaulingScanRow, InstantHaulingScanRow } from './haulingData';
import {
  assembleHaulingLoop,
  lockHaulingLoop,
  shownRowsByLane,
  type LockedLoop,
  type LoopAssembly,
} from './haulingLoopAssemble';
import { toViewRows } from './haulingView';

const hub = (id: string) => DAILY_JOB_HUBS.find((h) => h.id === id)!;
const JITA = hub('jita');
const AMARR = hub('amarr');
const FEES = {
  accountingLevel: 5,
  brokerRelationsLevel: 4,
  standing: { factionStanding: 0, corpStanding: 0 },
};
const FEES_AT = () => FEES;
const HOLDS: CargoHold[] = [{ kind: 'general', capacityM3: 1000 }];
const ELSEWHERE = 30001234;

function instantRow(typeId: number, from = JITA, to = AMARR): InstantHaulingScanRow {
  return {
    mode: 'instant',
    typeId,
    name: `Item ${typeId}`,
    fromHub: from,
    toHub: to,
    groupId: null,
    categoryId: null,
    unitVolumeM3: 1,
    buyLadder: [{ price: 100, units: 30, orders: 1 }],
    destLadder: [],
    destBuyLadder: [{ price: 130, units: 30, orders: 1 }],
  };
}

function scan(rows: HaulingScanRow[] = [], fetchedAt = 1000): HaulingScan {
  return { rows, scanned: rows.length, examinedTypeIds: [], overMaxPrice: 0, fetchedAt };
}

function viewRows(typeId: number, from = JITA, to = AMARR) {
  return toViewRows([instantRow(typeId, from, to)], FEES_AT);
}

function assembly(
  over: Partial<LoopAssembly> & { startSystemId?: number | null } = {}
): LoopAssembly {
  const { startSystemId = null, ...rest } = over;
  return {
    data: {
      scans: new Map([
        ['jita>amarr', scan([], 500)],
        ['amarr>jita', scan([], 300)],
      ]),
      jumps: new Map([
        ['jita>amarr', 9],
        ['amarr>jita', 9],
        ['home>jita', 4],
        ['jita>home', 4],
        ['home>amarr', 5],
        ['amarr>home', 5],
      ]),
      startSystemId,
      preference: 'shortest',
    },
    hubs: [JITA, AMARR],
    shownByLane: new Map([
      ['jita>amarr', viewRows(1)],
      ['amarr>jita', viewRows(2, AMARR, JITA)],
    ]),
    topUpReady: false,
    visitAll: false,
    feesAt: FEES_AT,
    maxSpend: null,
    orderSlots: null,
    holds: HOLDS,
    ...rest,
  };
}

describe('assembleHaulingLoop', () => {
  it('starts at the first chosen hub when the pilot has no location', () => {
    const result = assembleHaulingLoop(assembly());
    expect(result.located).toBe(false);
    expect(result.startHub).toBe(JITA);
    expect(result.startSystemId).toBe(JITA.systemId);
    expect(result.hubOf('amarr')).toBe(AMARR);
    expect(result.loop!.legs.map((leg) => `${leg.from}>${leg.to}`)).toEqual([
      'jita>amarr',
      'amarr>jita',
    ]);
    expect(result.loop!.legs.every((leg) => leg.plan !== null)).toBe(true);
  });

  it('starts at the chosen hub the pilot is in', () => {
    const result = assembleHaulingLoop(assembly({ startSystemId: AMARR.systemId }));
    expect(result.located).toBe(true);
    expect(result.startHub).toBe(AMARR);
    expect(result.startSystemId).toBe(AMARR.systemId);
    expect(result.loop!.legs[0]).toMatchObject({ from: 'amarr', to: 'jita' });
  });

  it("starts from the pilot's system, carrying nothing, when it is not a chosen hub", () => {
    const result = assembleHaulingLoop(assembly({ startSystemId: ELSEWHERE }));
    expect(result.located).toBe(true);
    expect(result.startHub).toBeNull();
    expect(result.startSystemId).toBe(ELSEWHERE);
    expect(result.loop!.legs[0]).toMatchObject({ from: HOME, plan: null });
    expect(result.loop!.legs.at(-1)).toMatchObject({ to: HOME, plan: null });
  });

  it('dates the loop by its oldest lane scan', () => {
    expect(assembleHaulingLoop(assembly()).fetchedAt).toBe(300);
  });

  it("finds a leg's row on its lane, and a top-up line's row on the Sell now lane", () => {
    const [main] = viewRows(1);
    const [now] = viewRows(1);
    const result = assembleHaulingLoop(
      assembly({
        topUpReady: true,
        shownByLane: new Map([
          ['jita>amarr', [main!]],
          ['jita>amarr|now', [now!]],
        ]),
      })
    );
    const line = { buyAt: 'jita', sellAt: 'amarr', typeId: 1, candidate: main!.candidate };
    expect(result.rowOf(line as CarryLine)).toBe(main);
    expect(result.rowOf({ ...line, topUp: true, candidate: now!.candidate } as CarryLine)).toBe(
      now
    );
    expect(result.rowOf({ ...line, typeId: 9 } as CarryLine)).toBeUndefined();
  });

  it('tops up a leg from the Sell now lanes once they are ready, not before', () => {
    const lanes = new Map([
      ['jita>amarr', viewRows(1)],
      ['jita>amarr|now', viewRows(2)],
    ]);
    const boughtOn = (topUpReady: boolean) =>
      assembleHaulingLoop(assembly({ topUpReady, shownByLane: lanes })).loop!.legs[0]!.plan!.bought;
    expect(boughtOn(false).map((line) => line.typeId)).toEqual([1]);
    expect(boughtOn(true).map((line) => [line.typeId, line.topUp])).toEqual([
      [1, undefined],
      [2, true],
    ]);
  });
});

describe('lockHaulingLoop', () => {
  const assembled = assembleHaulingLoop(assembly());
  const lock = (over: Partial<LockedLoop>): LockedLoop => ({
    key: 'lock',
    path: loopPath(assembled.loop!),
    skipped: [],
    legs: [],
    ...over,
  });

  it('hands over the assembled loop, less its replanner, when nothing is locked', () => {
    const { replanAlong, ...shown } = assembled;
    expect(lockHaulingLoop(assembled, null)).toEqual(shown);
    expect(lockHaulingLoop(assembled, null)).not.toHaveProperty('replanAlong');
    expect(replanAlong).toBeTypeOf('function');
  });

  it('replans along the locked path, keeping the legs before the first edit', () => {
    const second = assembled.loop!.legs[1]!.plan!;
    const edits = editLines(undefined, [second.bought[0]!], { selected: false });
    const skipped = [{ hub: 'dodixie', reason: 'earnsLess' as const }];
    const { loop } = lockHaulingLoop(assembled, lock({ legs: [undefined, edits], skipped }));
    expect(loop!.legs[0]!.plan).toBe(assembled.loop!.legs[0]!.plan);
    expect(loop!.legs[1]!.plan!.bought).toEqual([]);
    expect(loop!.legs[1]!.plan!.unticked.map((line) => line.typeId)).toEqual([2]);
    expect(loop!.skipped).toEqual(skipped);
  });

  it('plans every leg again when the loop no longer takes the locked path', () => {
    const path = ['amarr', 'jita', 'amarr'];
    const { loop } = lockHaulingLoop(assembled, lock({ path, legs: [undefined, undefined] }));
    expect(loopPath(loop!)).toEqual(path);
    expect(loop!.legs.map((leg) => leg.plan?.bought.map((line) => line.typeId))).toEqual([
      [2],
      [1],
    ]);
  });

  it('keeps every leg of a locked loop that has no edit yet', () => {
    const { loop } = lockHaulingLoop(assembled, lock({}));
    loop!.legs.forEach((leg, i) => expect(leg.plan).toBe(assembled.loop!.legs[i]!.plan));
  });
});

describe('shownRowsByLane', () => {
  const filters = { maxDays: null, minMarginPct: -100, steadyOnly: false, maxUnitPrice: null };

  it('keys each lane by its hubs, and the Sell now lanes with a suffix', () => {
    const lanes = shownRowsByLane(
      new Map([['jita>amarr', scan([instantRow(1)])]]),
      new Map([['jita>amarr', scan([instantRow(2)])]]),
      FEES_AT,
      undefined,
      filters
    );
    expect([...lanes.keys()]).toEqual(['jita>amarr', 'jita>amarr|now']);
    expect(lanes.get('jita>amarr')!.map((row) => row.typeId)).toEqual([1]);
    expect(lanes.get('jita>amarr|now')!.map((row) => row.typeId)).toEqual([2]);
  });

  it('has no Sell now lanes until they are scanned', () => {
    const lanes = shownRowsByLane(
      new Map([['jita>amarr', scan([instantRow(1)])]]),
      null,
      FEES_AT,
      undefined,
      filters
    );
    expect([...lanes.keys()]).toEqual(['jita>amarr']);
  });
});
