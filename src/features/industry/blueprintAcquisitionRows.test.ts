import { describe, expect, it } from 'vitest';
import type { BpcSearchRow } from '@/engine/contracts/bpcSearch';
import {
  acquisitionRows,
  autoPickRow,
  communityTierRows,
  currentPickRow,
  filterAcquisitionRows,
  hasPlace,
  quickPicks,
  sourceGroupOf,
  type AcquisitionRow,
  type AcquisitionRowsInput,
} from './blueprintAcquisitionRows';
import type {
  ContractOfferRow,
  InventTierRow,
  LpOfferRow,
  MarketSellRow,
} from './blueprintAcquisitionSources';

const BP = 17477;

function contract(overrides: Partial<ContractOfferRow> = {}): ContractOfferRow {
  return {
    kind: 'contract',
    contractId: 1,
    regionId: 10000002,
    locationId: 60003760,
    me: 10,
    te: 20,
    runs: 10,
    quantity: 1,
    price: 1_390_000,
    isStartingBid: false,
    isMultiType: false,
    iskPerRun: 139_000,
    pickable: true,
    ...overrides,
  };
}

function market(overrides: Partial<MarketSellRow> = {}): MarketSellRow {
  return {
    kind: 'market',
    orderId: 9,
    locationId: 60003760,
    price: 1_959_000_000,
    volumeRemain: 1,
    atHub: true,
    me: 0,
    te: 0,
    pickable: true,
    ...overrides,
  };
}

function lp(overrides: Partial<LpOfferRow> = {}): LpOfferRow {
  return {
    kind: 'lp',
    corporationId: 1000129,
    offerId: 5,
    corpName: 'Outer Ring Excavations',
    iskCost: 75_000,
    lpCost: 1_000,
    quantity: 1,
    requiredItemCount: 0,
    turnInCost: 0,
    price: 1_275_000,
    lpPriced: true,
    lpRate: 1_200,
    lpRateSource: 'yours',
    me: 0,
    te: 0,
    pickable: true,
    ...overrides,
  };
}

function invent(overrides: Partial<InventTierRow> = {}): InventTierRow {
  return {
    kind: 'invent',
    decryptor: null,
    chance: 0.4,
    me: 2,
    te: 4,
    runs: 10,
    attemptCost: 2_000_000,
    expectedCostPerCopy: 5_000_000,
    expectedCostPerRun: 500_000,
    price: 5_000_000,
    pickable: true,
    ...overrides,
  };
}

function community(overrides: Partial<Extract<BpcSearchRow, { source: 'community' }>> = {}) {
  return {
    source: 'community' as const,
    typeId: BP,
    me: 10,
    te: 18,
    runs: -1,
    quantity: 1,
    price: 0 as const,
    memberUid: 'u1',
    memberName: 'Ana',
    communities: [],
    stale: false,
    asOf: null,
    locationName: 'K2-18 - Home',
    systemName: 'K2-18',
    regionId: null,
    space: null,
    systemId: 30001234,
    ...overrides,
  };
}

function input(overrides: Partial<AcquisitionRowsInput> = {}): AcquisitionRowsInput {
  return {
    owned: [],
    community: [],
    contracts: [],
    market: [],
    lp: [],
    invent: [],
    ...overrides,
  };
}

const twoRuns = { neededRuns: 2 };
const NO_REACTIONS: ReadonlySet<number> = new Set();

describe('communityTierRows', () => {
  it('keeps only Shared Blueprints of this type, a BPO as unlimited runs', () => {
    const rows = communityTierRows(
      [
        community(),
        community({ typeId: 1, memberName: 'Other' }),
        community({ runs: 5, quantity: 2, stale: true, memberName: 'Bo' }),
      ] as BpcSearchRow[],
      BP,
      NO_REACTIONS
    );
    expect(rows).toEqual([
      expect.objectContaining({ kind: 'community', memberName: 'Ana', runs: null, me: 10, te: 18 }),
      expect.objectContaining({ memberName: 'Bo', runs: 5, quantity: 2, stale: true }),
    ]);
  });

  it('offers Ask to copy only on an original shared into a community', () => {
    const [copy, original] = communityTierRows(
      [
        community({ runs: 5, communities: [{ id: 'c1', name: 'Haulers' }] }),
        community({ communities: [{ id: 'c1', name: 'Haulers' }] }),
      ] as BpcSearchRow[],
      BP,
      NO_REACTIONS
    );
    expect(copy!.askable).toBeNull();
    expect(original!.askable).toMatchObject({ memberUid: 'u1', runs: -1 });
  });

  it('lists no Shared Blueprints for a reaction formula, which cannot be copied', () => {
    const shared = [community({ communities: [{ id: 'c1', name: 'Haulers' }] })] as BpcSearchRow[];
    expect(communityTierRows(shared, BP, new Set([BP]))).toEqual([]);
  });

  it('ignores rows from other sources', () => {
    const notCommunity = { ...community(), source: 'contract' } as unknown as BpcSearchRow;
    expect(communityTierRows([notCommunity], BP, NO_REACTIONS)).toEqual([]);
  });
});

describe('acquisitionRows', () => {
  it('prices a copy for the plan as the listings it takes to cover the runs', () => {
    const [oneRun, tenRuns] = acquisitionRows(
      input({
        contracts: [
          { row: contract({ runs: 1, price: 298_000, iskPerRun: 298_000 }), count: 15 },
          { row: contract(), count: 16 },
        ],
      }),
      twoRuns
    );
    expect(oneRun).toMatchObject({
      source: 'contract',
      planCost: 596_000,
      perRun: 298_000,
      offers: 15,
    });
    expect(tenRuns).toMatchObject({
      planCost: 1_390_000,
      perRun: 139_000,
      original: false,
      runs: 10,
    });
  });

  it('subtracts owned runs at the same tier before buying copies', () => {
    const rows = acquisitionRows(
      input({
        owned: [{ kind: 'owned', me: 10, te: 20, runs: 1 }],
        contracts: [{ row: contract({ runs: 1, price: 298_000 }), count: 1 }],
      }),
      { neededRuns: 3 }
    );
    expect(rows.find((r) => r.source === 'contract')!.planCost).toBe(596_000);
  });

  it('never subtracts owned runs held at another tier', () => {
    const rows = acquisitionRows(
      input({
        owned: [{ kind: 'owned', me: 8, te: 16, runs: 1 }],
        contracts: [{ row: contract({ runs: 1, price: 298_000 }), count: 1 }],
      }),
      { neededRuns: 3 }
    );
    expect(rows.find((r) => r.source === 'contract')!.planCost).toBe(894_000);
  });

  it('prices an owned copy that falls short at the cheapest top-up at its tier', () => {
    const [owned] = acquisitionRows(
      input({
        owned: [{ kind: 'owned', me: 10, te: 20, runs: 1 }],
        contracts: [{ row: contract({ runs: 1, price: 298_000 }), count: 1 }],
      }),
      { neededRuns: 3 }
    );
    expect(owned).toMatchObject({ source: 'owned', coveredRuns: 1, planCost: 596_000 });
  });

  it('prices an owned copy that covers the plan at nothing', () => {
    const [owned] = acquisitionRows(
      input({ owned: [{ kind: 'owned', me: 10, te: 20, runs: 5 }] }),
      { neededRuns: 3 }
    );
    expect(owned).toMatchObject({ coveredRuns: null, planCost: 0 });
  });

  it('counts one purchase for an original, and for any row when the plan runs are unknown', () => {
    const rows = acquisitionRows(
      input({
        contracts: [
          { row: contract({ runs: null, price: 2_110_000_000, iskPerRun: null }), count: 1 },
          { row: contract({ runs: 1, price: 298_000 }), count: 1 },
        ],
        market: [{ row: market(), count: 3 }],
      }),
      null
    );
    expect(rows.map((r) => r.planCost)).toEqual([2_110_000_000, 298_000, 1_959_000_000]);
    expect(rows[0]).toMatchObject({ original: true, runs: null });
    expect(rows[2]).toMatchObject({ source: 'market', original: true, offers: 3 });
  });

  it('makes owned and Shared Blueprints free', () => {
    const rows = acquisitionRows(
      input({
        owned: [{ kind: 'owned', me: 10, te: 20, runs: 3 }],
        community: communityTierRows([community()] as BpcSearchRow[], BP, NO_REACTIONS),
      }),
      twoRuns
    );
    expect(rows.map((r) => [r.source, r.planCost, r.price])).toEqual([
      ['owned', 0, null],
      ['community', 0, null],
    ]);
    expect(rows[1]).toMatchObject({ original: true, systemId: 30001234 });
  });

  it('blocks a bundle and a barter contract and hides their price', () => {
    const rows = acquisitionRows(
      input({
        contracts: [
          { row: contract({ isMultiType: true, pickable: false }), count: 1 },
          { row: contract({ price: 0, pickable: false, iskPerRun: null }), count: 1 },
        ],
      }),
      twoRuns
    );
    expect(rows.map((r) => [r.blocked, r.price, r.planCost, r.pickable])).toEqual([
      ['bundle', null, null, false],
      ['barter', null, null, false],
    ]);
  });

  it('keeps an auction usable, flagged as a starting bid', () => {
    const [row] = acquisitionRows(
      input({ contracts: [{ row: contract({ isStartingBid: true }), count: 1 }] }),
      twoRuns
    );
    expect(row).toMatchObject({ pickable: true, blocked: null, startingBid: true });
  });

  it('prices LP per redemption and invention per whole copy', () => {
    const rows = acquisitionRows(input({ lp: [lp({ quantity: 1 })], invent: [invent()] }), twoRuns);
    expect(rows[0]).toMatchObject({ source: 'lp', planCost: 2_550_000, perRun: 1_275_000 });
    expect(rows[1]).toMatchObject({ source: 'invent', planCost: 5_000_000, perRun: 500_000 });
  });

  it('lists your Invention Plan as one of yours, priced per whole copy and placeless', () => {
    const [row] = acquisitionRows(
      input({
        inventionPlan: [
          {
            kind: 'inventionPlan',
            planId: 'inv',
            planName: 'Ishtar Blueprint copy',
            decryptorName: null,
            me: 2,
            te: 4,
            runs: 1,
            price: 3_000_000,
            perRun: 3_000_000,
            pickable: true,
          },
        ],
      }),
      twoRuns
    );
    expect(row).toMatchObject({
      key: 'inventionPlan:inv',
      source: 'inventionPlan',
      planCost: 6_000_000,
      perRun: 3_000_000,
      pickable: true,
    });
    expect(sourceGroupOf(row!.source)).toBe('yours');
    expect(hasPlace(row!)).toBe(false);
  });

  it('marks an LP offer with no LP rate as unpriced', () => {
    const [row] = acquisitionRows(input({ lp: [lp({ pickable: false })] }), twoRuns);
    expect(row).toMatchObject({ pickable: false, blocked: 'unpriced', planCost: null });
  });

  it('gives every row a distinct key', () => {
    const rows = acquisitionRows(
      input({
        contracts: [
          { row: contract(), count: 1 },
          { row: contract({ price: 5_000_000 }), count: 1 },
        ],
      }),
      twoRuns
    );
    expect(new Set(rows.map((r) => r.key)).size).toBe(2);
  });
});

function rowsFixture(): AcquisitionRow[] {
  return acquisitionRows(
    input({
      owned: [{ kind: 'owned', me: 10, te: 20, runs: 3 }],
      community: communityTierRows(
        [
          community({ stale: true }),
          community({ me: 8, te: 16, memberName: 'Cy' }),
        ] as BpcSearchRow[],
        BP,
        NO_REACTIONS
      ),
      contracts: [
        { row: contract({ runs: 1, price: 298_000, locationId: 1 }), count: 15 },
        { row: contract({ locationId: 2 }), count: 16 },
        {
          row: contract({ runs: null, price: 2_110_000_000, iskPerRun: null, locationId: 2 }),
          count: 1,
        },
        { row: contract({ isMultiType: true, pickable: false }), count: 1 },
      ],
      market: [{ row: market(), count: 1 }],
      lp: [lp()],
    }),
    twoRuns
  );
}

describe('filterAcquisitionRows', () => {
  const all = {
    sources: new Set(['yours', 'contract', 'market', 'lp', 'invent'] as const),
    type: 'all' as const,
    minMe: 0,
    minTe: 0,
    hideBlocked: false,
  };

  it('filters by source group, copy or original, min ME/TE and hidden blocked rows', () => {
    const rows = rowsFixture();
    expect(
      filterAcquisitionRows(rows, { ...all, sources: new Set(['yours']) }).map((r) => r.source)
    ).toEqual(['owned', 'community', 'community']);
    expect(filterAcquisitionRows(rows, { ...all, type: 'original' }).every((r) => r.original)).toBe(
      true
    );
    expect(filterAcquisitionRows(rows, { ...all, type: 'copy' }).some((r) => r.original)).toBe(
      false
    );
    expect(
      filterAcquisitionRows(rows, { ...all, minMe: 10, minTe: 20 }).every(
        (r) => r.me >= 10 && r.te >= 20
      )
    ).toBe(true);
    expect(filterAcquisitionRows(rows, { ...all, hideBlocked: true }).some((r) => r.blocked)).toBe(
      false
    );
  });

  it('drops rows outside an allowed set of systems, keeping rows with no place', () => {
    const rows = rowsFixture();
    const systemOf = (row: AcquisitionRow) => (row.locationId === 1 ? 300 : row.systemId);
    const kept = filterAcquisitionRows(rows, all, { allowed: new Set([300]), systemOf });
    expect(kept.map((r) => r.source)).toEqual(['owned', 'contract', 'lp']);
  });
});

describe('quickPicks', () => {
  it('finds what is already yours, the cheapest buy, the closest buy and the best original', () => {
    const rows = rowsFixture();
    const jumps = (row: AcquisitionRow) =>
      row.locationId === 1 ? 8 : row.locationId === 2 ? 4 : null;
    const picks = quickPicks(rows, jumps);
    expect(picks.yours?.source).toBe('owned');
    expect(picks.cheapest).toMatchObject({ source: 'contract', planCost: 298_000 });
    expect(picks.closest).toMatchObject({ locationId: 2, planCost: 1_390_000 });
    expect(picks.original).toMatchObject({ original: true, me: 10, planCost: 2_110_000_000 });
  });

  it('prefers a fresh Shared Blueprint over a stale one', () => {
    const rows = rowsFixture().filter((r) => r.source !== 'owned');
    expect(quickPicks(rows, () => null).yours).toMatchObject({ source: 'community', stale: false });
  });

  it('never headlines a starting bid as the cheapest or closest buy', () => {
    const rows = acquisitionRows(
      input({
        contracts: [
          { row: contract({ price: 1, isStartingBid: true, locationId: 1 }), count: 1 },
          { row: contract({ price: 5_000_000, locationId: 2 }), count: 1 },
        ],
      }),
      null
    );
    const picks = quickPicks(rows, () => 1);
    expect(picks.cheapest).toMatchObject({ planCost: 5_000_000, startingBid: false });
    expect(picks.closest?.startingBid).toBe(false);
  });

  it('has no closest pick while jumps are unknown', () => {
    expect(quickPicks(rowsFixture(), () => null).closest).toBeNull();
  });
});

describe('autoPickRow', () => {
  it('finds the row the automatic tier resolved to', () => {
    const rows = rowsFixture();
    expect(autoPickRow(rows, { me: 10, te: 20 })?.source).toBe('owned');
    expect(
      autoPickRow(rows, { me: 10, te: 18, community: { memberName: 'Ana', stale: true } })
    ).toMatchObject({
      source: 'community',
      memberName: 'Ana',
    });
    expect(
      autoPickRow(
        rows.filter((r) => r.source !== 'owned'),
        { me: 10, te: 20 }
      )
    ).toMatchObject({
      planCost: 298_000,
    });
    expect(autoPickRow(rows, { me: 3, te: 3 })).toBeNull();
  });

  it('prefers an invention row when the tier is invented', () => {
    const rows = acquisitionRows(
      input({ invent: [invent()], contracts: [{ row: contract({ me: 2, te: 4 }), count: 1 }] }),
      twoRuns
    );
    expect(autoPickRow(rows, { me: 2, te: 4, invented: true })?.source).toBe('invent');
  });
});

describe('currentPickRow', () => {
  it('finds the row the override was written from', () => {
    const rows = rowsFixture();
    const tenRun = rows.find((r) => r.source === 'contract' && r.runs === 10)!;
    expect(
      currentPickRow(rows, {
        acquisitionTierOverride: { me: 10, te: 20 },
        overridePrice: 1_390_000,
      })
    ).toBe(tenRun);
    expect(
      currentPickRow(rows, { acquisitionTierOverride: { me: 1, te: 2 }, overridePrice: 5 })
    ).toBeNull();
    expect(currentPickRow(rows, undefined)).toBeNull();
  });

  it('marks the Shared Blueprint, not an owned copy at the same tier, when the tier came from it', () => {
    const rows = acquisitionRows(
      input({
        owned: [{ kind: 'owned', me: 10, te: 18, runs: 3 }],
        community: communityTierRows([community()] as BpcSearchRow[], BP, NO_REACTIONS),
      }),
      null
    );
    const sourcing = { acquisitionTierOverride: { me: 10, te: 18 } };
    expect(currentPickRow(rows, sourcing)?.source).toBe('owned');
    expect(
      currentPickRow(rows, sourcing, {
        me: 10,
        te: 18,
        community: { memberName: 'Ana', stale: true },
      })?.source
    ).toBe('community');
  });
});
