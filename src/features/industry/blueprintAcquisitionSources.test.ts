import { describe, it, expect } from 'vitest';
import type { BpcContractRow } from '@/engine/contracts/bpcSearch';
import type { LoyaltyStoreOffer, RegionOrder } from '@/esi/endpoints';
import type { LpOfferMatch } from '@/features/market/appraisalLpAcquisition';
import { inventionQuote } from '@/engine/industry/invention';
import {
  cheapestInventRow,
  cheapestRow,
  contractOfferRows,
  groupContractOffers,
  groupMarketSells,
  inventTierRows,
  inventionPlanFor,
  inventionPlanTierRow,
  isCurrentPick,
  lpOfferRows,
  lpPickPrice,
  marketSellRows,
  overridePatchFor,
  withSpreadJobs,
  ownedTierRows,
  runsForPickedRow,
  SECTION_ROW_LIMIT,
  sectionRows,
} from './blueprintAcquisitionSources';

const ASTERO_BP = 33468;
const THE_FORGE = 10000002;
const DOMAIN = 10000043;

function contract(overrides: Partial<BpcContractRow> = {}): BpcContractRow {
  return {
    contractId: 1,
    regionId: THE_FORGE,
    locationId: 60003760,
    typeId: ASTERO_BP,
    price: 30_000_000,
    isAuction: false,
    me: 10,
    te: 20,
    runs: 10,
    quantity: 1,
    dateExpired: 0,
    isMultiType: false,
    ...overrides,
  };
}

describe('contractOfferRows', () => {
  it("lists this blueprint's copies and originals in the chosen region, cheapest first", () => {
    const rows = contractOfferRows({
      copies: [
        contract({ contractId: 1, price: 30_000_000 }),
        contract({ contractId: 2, price: 10_000_000 }),
        contract({ contractId: 3, typeId: 999 }),
        contract({ contractId: 4, regionId: DOMAIN }),
      ],
      originals: [contract({ contractId: 5, runs: -1, price: 20_000_000, me: 0, te: 0 })],
      blueprintTypeID: ASTERO_BP,
      regionId: THE_FORGE,
    });
    expect(rows.map((row) => row.contractId)).toEqual([2, 5, 1]);
  });

  it('lists every region when no region is chosen', () => {
    const rows = contractOfferRows({
      copies: [contract({ contractId: 1 }), contract({ contractId: 4, regionId: DOMAIN })],
      originals: [],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(rows.map((row) => row.contractId).sort()).toEqual([1, 4]);
  });

  it('gives a copy its ISK/run over every run the listing buys, and an original none', () => {
    const [copyRow, originalRow] = contractOfferRows({
      copies: [contract({ price: 30_000_000, runs: 10, quantity: 3 })],
      originals: [contract({ contractId: 5, runs: -1, price: 900_000_000 })],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(copyRow).toMatchObject({ runs: 10, quantity: 3, iskPerRun: 1_000_000 });
    expect(originalRow).toMatchObject({ runs: null, iskPerRun: null });
  });

  it('prices an auction at its buyout when it has one, else flags the price as a starting bid', () => {
    const rows = contractOfferRows({
      copies: [
        contract({ contractId: 1, isAuction: true, price: 1_000_000, buyout: 50_000_000 }),
        contract({ contractId: 2, isAuction: true, price: 2_000_000 }),
      ],
      originals: [],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(rows.find((row) => row.contractId === 1)).toMatchObject({
      price: 50_000_000,
      isStartingBid: false,
    });
    expect(rows.find((row) => row.contractId === 2)).toMatchObject({
      price: 2_000_000,
      isStartingBid: true,
    });
  });

  it('never lets a multi-type bundle or a zero-price barter be picked, and sorts them last', () => {
    const rows = contractOfferRows({
      copies: [
        contract({ contractId: 1, price: 1_000_000, isMultiType: true }),
        contract({ contractId: 2, price: 0 }),
        contract({ contractId: 3, price: 40_000_000 }),
      ],
      originals: [],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(rows.map((row) => row.contractId)).toEqual([3, 1, 2]);
    expect(rows.map((row) => row.pickable)).toEqual([true, false, false]);
    expect(rows[1].iskPerRun).toBeNull();
  });
});

describe('groupContractOffers', () => {
  const rowsOf = (copies: BpcContractRow[], originals: BpcContractRow[] = []) =>
    contractOfferRows({ copies, originals, blueprintTypeID: ASTERO_BP, regionId: null });

  it('merges listings that show and pick identically into one group with a count', () => {
    const groups = groupContractOffers(
      rowsOf([
        contract({ contractId: 1, runs: 50, price: 2_000_000 }),
        contract({ contractId: 2, runs: 50, price: 2_000_000 }),
        contract({ contractId: 3, runs: 50, price: 2_000_000 }),
      ])
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].count).toBe(3);
    expect(groups[0].row.contractId).toBe(1);
    expect(overridePatchFor(groups[0].row)).toEqual({
      acquisitionTierOverride: { me: 10, te: 20, original: false },
      overridePrice: 2_000_000,
    });
  });

  it('keeps apart listings that differ in runs, tier, price, station, kind, quantity or bid', () => {
    const groups = groupContractOffers(
      rowsOf(
        [
          contract({ contractId: 1 }),
          contract({ contractId: 2, runs: 20 }),
          contract({ contractId: 3, me: 9 }),
          contract({ contractId: 4, te: 18 }),
          contract({ contractId: 5, price: 31_000_000 }),
          contract({ contractId: 6, locationId: 60008494 }),
          contract({ contractId: 7, quantity: 2 }),
          contract({ contractId: 8, isAuction: true }),
        ],
        [contract({ contractId: 9, runs: -1 })]
      )
    );
    expect(groups).toHaveLength(9);
    expect(groups.every((g) => g.count === 1)).toBe(true);
  });

  it('never merges a bundle with a plain listing, but merges identical bundles', () => {
    const groups = groupContractOffers(
      rowsOf([
        contract({ contractId: 1 }),
        contract({ contractId: 2, isMultiType: true }),
        contract({ contractId: 3, isMultiType: true }),
      ])
    );
    expect(groups.map((g) => [g.row.contractId, g.count])).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  it('keeps sort order, each group at its first member, so cheapest stays first', () => {
    const groups = groupContractOffers(
      rowsOf([
        contract({ contractId: 1, price: 30_000_000 }),
        contract({ contractId: 2, price: 10_000_000 }),
        contract({ contractId: 3, price: 30_000_000 }),
        contract({ contractId: 4, price: 20_000_000 }),
      ])
    );
    expect(groups.map((g) => [g.row.contractId, g.count])).toEqual([
      [2, 1],
      [4, 1],
      [1, 2],
    ]);
    expect(cheapestRow(groups.map((g) => g.row))?.contractId).toBe(2);
  });
});

describe('sectionRows', () => {
  const pickable = (id: number) => ({ id, pickable: true });
  const unpickable = (id: number) => ({ id, pickable: false });
  const isPickable = (r: { pickable: boolean }) => r.pickable;

  it('drops unpickable rows when anything in the section can be picked', () => {
    const { shown, total } = sectionRows([pickable(1), unpickable(2), pickable(3)], isPickable);
    expect(shown.map((r) => r.id)).toEqual([1, 3]);
    expect(total).toBe(2);
  });

  it('keeps unpickable rows when they are all the section has', () => {
    const { shown, total } = sectionRows([unpickable(1), unpickable(2)], isPickable);
    expect(shown.map((r) => r.id)).toEqual([1, 2]);
    expect(total).toBe(2);
  });

  it(`caps at ${SECTION_ROW_LIMIT} rows in order, reporting how many there were`, () => {
    const rows = Array.from({ length: 13 }, (_, i) => pickable(i));
    const { shown, total } = sectionRows([unpickable(99), ...rows], isPickable);
    expect(SECTION_ROW_LIMIT).toBe(10);
    expect(shown.map((r) => r.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(total).toBe(13);
  });

  it('caps after grouping: duplicates fold first, then the cap counts groups', () => {
    const copies = Array.from({ length: 12 }, (_, i) =>
      contract({ contractId: i, price: i < 3 ? 1_000_000 : 1_000_000 + i })
    );
    const groups = groupContractOffers(
      contractOfferRows({ copies, originals: [], blueprintTypeID: ASTERO_BP, regionId: null })
    );
    const { shown, total } = sectionRows(groups, (g) => g.row.pickable);
    expect(total).toBe(10);
    expect(shown).toHaveLength(10);
    expect(shown[0].count).toBe(3);
  });
});

describe('cheapestRow', () => {
  it('is the first pickable row', () => {
    const rows = contractOfferRows({
      copies: [
        contract({ contractId: 1, price: 1_000_000, isMultiType: true }),
        contract({ contractId: 3, price: 40_000_000 }),
      ],
      originals: [],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(cheapestRow(rows)?.contractId).toBe(3);
  });

  it('is null when nothing can be picked', () => {
    expect(cheapestRow([])).toBeNull();
  });
});

const JITA_44 = 60003760;

function order(overrides: Partial<RegionOrder> = {}): RegionOrder {
  return {
    duration: 90,
    is_buy_order: false,
    issued: '2026-09-01T00:00:00Z',
    location_id: JITA_44,
    min_volume: 1,
    order_id: 1,
    price: 5_000_000,
    range: 'region',
    system_id: 30000142,
    type_id: ASTERO_BP,
    volume_remain: 3,
    volume_total: 3,
    ...overrides,
  };
}

describe('marketSellRows', () => {
  it('lists every sell order in the region cheapest first, ignoring buy orders', () => {
    const rows = marketSellRows(
      [
        order({ order_id: 1, price: 9_000_000 }),
        order({ order_id: 2, price: 4_000_000, location_id: 60008494 }),
        order({ order_id: 3, price: 1_000_000, is_buy_order: true }),
      ],
      JITA_44
    );
    expect(rows.map((row) => row.orderId)).toEqual([2, 1]);
  });

  it("marks orders at the hub's own station, and prices every market BPO as ME0/TE0", () => {
    const rows = marketSellRows(
      [order({ order_id: 1 }), order({ order_id: 2, location_id: 60008494, price: 6_000_000 })],
      JITA_44
    );
    expect(rows).toEqual([
      expect.objectContaining({ orderId: 1, atHub: true, me: 0, te: 0, pickable: true }),
      expect.objectContaining({ orderId: 2, atHub: false }),
    ]);
  });
});

describe('groupMarketSells', () => {
  it('merges orders at one price and station, counting orders and summing volume', () => {
    const groups = groupMarketSells(
      marketSellRows(
        [
          order({ order_id: 1, price: 5_000_000, volume_remain: 3 }),
          order({ order_id: 2, price: 4_000_000, location_id: 60008494 }),
          order({ order_id: 3, price: 5_000_000, volume_remain: 2 }),
          order({ order_id: 4, price: 4_000_000, volume_remain: 1 }),
        ],
        JITA_44
      )
    );
    expect(groups.map((g) => [g.row.orderId, g.count, g.row.volumeRemain])).toEqual([
      [2, 1, 3],
      [4, 1, 1],
      [1, 2, 5],
    ]);
    expect(overridePatchFor(groups[2].row)).toEqual({
      acquisitionTierOverride: { me: 0, te: 0, original: true },
      overridePrice: 5_000_000,
    });
  });
});

const LP_OFFER: LoyaltyStoreOffer = {
  offer_id: 1,
  type_id: ASTERO_BP,
  quantity: 1,
  isk_cost: 12_000_000,
  lp_cost: 950_000,
  required_items: [],
};

const WITH_TURN_IN: LoyaltyStoreOffer = {
  ...LP_OFFER,
  required_items: [{ type_id: 587, quantity: 1 }],
};

function lpMatch(overrides: Partial<LpOfferMatch> = {}): LpOfferMatch {
  return {
    corporationId: 1000125,
    corpName: 'Sisters of EVE',
    offer: LP_OFFER,
    playerLp: 0,
    ...overrides,
  };
}

describe('lpPickPrice', () => {
  it("adds the LP at the pilot's ISK-per-LP rate to the ISK cost", () => {
    expect(lpPickPrice(12_000_000, 950_000, 1_000)).toBe(962_000_000);
  });

  it('is the ISK cost alone when nothing prices the LP', () => {
    expect(lpPickPrice(12_000_000, 950_000, null)).toBe(12_000_000);
  });
});

const yours = (rate: number) => ({ rate, source: 'yours' as const });
const unpriced = { rate: null, source: null };

describe('lpOfferRows', () => {
  it('prices every offer at ISK + LP x rate, cheapest first, as ME0/TE0', () => {
    const rows = lpOfferRows(
      [
        lpMatch({ corporationId: 1 }),
        lpMatch({
          corporationId: 2,
          offer: { ...LP_OFFER, isk_cost: 5_000_000, lp_cost: 2_000_000 },
        }),
      ],
      yours(10)
    );
    expect(rows.map((row) => [row.corporationId, row.price])).toEqual([
      [1, 21_500_000],
      [2, 25_000_000],
    ]);
    expect(rows[0]).toMatchObject({ me: 0, te: 0, pickable: true, lpPriced: true });
  });

  it('says the price is ISK only when nothing prices the LP', () => {
    expect(lpOfferRows([lpMatch()], unpriced)[0]).toMatchObject({
      price: 12_000_000,
      lpPriced: false,
      lpRate: null,
      pickable: false,
    });
  });

  it('charges only the ISK and turn-ins when the LP is free, and stays pickable', () => {
    const [row] = lpOfferRows(
      [lpMatch({ offer: WITH_TURN_IN })],
      { rate: 0, source: 'free' },
      () => 300_000
    );
    expect(row).toMatchObject({
      price: 12_300_000,
      lpPriced: true,
      lpRateSource: 'free',
      pickable: true,
    });
  });

  it('rounds a computed price to whole ISK', () => {
    const [row] = lpOfferRows([lpMatch()], yours(2_883.563_888_9), () => 88_800_000.4);
    expect(Number.isInteger(row.price)).toBe(true);
  });

  it('adds the turn-ins still to buy, so the row costs what automatic pricing charges', () => {
    const [row] = lpOfferRows([lpMatch({ offer: WITH_TURN_IN })], unpriced, () => 300_000);
    expect(row).toMatchObject({ price: 12_300_000, turnInCost: 300_000 });
  });

  it('prices the ISK/LP side alone when the turn-ins cannot be priced, and says so', () => {
    const [row] = lpOfferRows([lpMatch({ offer: WITH_TURN_IN })], unpriced, () => null);
    expect(row).toMatchObject({ price: 12_000_000, turnInCost: null });
  });
});

describe('ownedTierRows', () => {
  it('groups copies into one row per tier, runs summed, best tier first', () => {
    expect(
      ownedTierRows([
        { me: 8, te: 16, runs: 5 },
        { me: 10, te: 20, runs: 2 },
        { me: 8, te: 16, runs: 3 },
      ])
    ).toEqual([
      expect.objectContaining({ kind: 'owned', me: 10, te: 20, runs: 2 }),
      expect.objectContaining({ kind: 'owned', me: 8, te: 16, runs: 8 }),
    ]);
  });

  it('reports a tier holding an original as unlimited', () => {
    expect(
      ownedTierRows([
        { me: 10, te: 20, runs: 4 },
        { me: 10, te: 20, runs: -1 },
      ])
    ).toEqual([expect.objectContaining({ runs: null })]);
  });
});

describe('overridePatchFor', () => {
  it('forces an owned tier without a price — the engine prices owned stock itself', () => {
    const [owned] = ownedTierRows([{ me: 8, te: 16, runs: 5 }]);
    expect(overridePatchFor(owned)).toEqual({
      acquisitionTierOverride: { me: 8, te: 16 },
      overridePrice: undefined,
    });
  });

  it("forces a contract listing's tier at its whole asking price", () => {
    const [row] = contractOfferRows({
      copies: [contract({ me: 9, te: 18, price: 30_000_000, runs: 10, quantity: 3 })],
      originals: [],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(overridePatchFor(row)).toEqual({
      acquisitionTierOverride: { me: 9, te: 18, original: false },
      overridePrice: 30_000_000,
    });
  });

  it('forces a market BPO at ME0/TE0 and its order price', () => {
    const [row] = marketSellRows([order({ price: 7_500_000 })], JITA_44);
    expect(overridePatchFor(row)).toEqual({
      acquisitionTierOverride: { me: 0, te: 0, original: true },
      overridePrice: 7_500_000,
    });
  });

  it('forces an LP copy at ME0/TE0 and its ISK + LP-at-rate price', () => {
    const [row] = lpOfferRows([lpMatch()], yours(10));
    expect(overridePatchFor(row)).toEqual({
      acquisitionTierOverride: { me: 0, te: 0, original: false },
      overridePrice: 21_500_000,
    });
  });
});

describe('runsForPickedRow — job runs the in-game Industry window would fill in', () => {
  it("fills an owned copy tier's remaining runs", () => {
    const [owned] = ownedTierRows([{ me: 10, te: 20, runs: 150 }]);
    expect(runsForPickedRow(owned)).toBe(150);
  });

  it('sums every owned copy at the picked tier — a plan builds with all of them', () => {
    const [owned] = ownedTierRows([
      { me: 10, te: 20, runs: 10 },
      { me: 10, te: 20, runs: 10 },
    ]);
    expect(runsForPickedRow(owned)).toBe(20);
  });

  it('starts an owned original at 1 run', () => {
    const [owned] = ownedTierRows([{ me: 10, te: 20, runs: -1 }]);
    expect(runsForPickedRow(owned)).toBe(1);
  });

  it("fills every run a contract's copies bring", () => {
    const [row] = contractOfferRows({
      copies: [contract({ me: 9, te: 18, runs: 10, quantity: 3 })],
      originals: [],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(runsForPickedRow(row)).toBe(30);
  });

  it('starts a contract original at 1 run', () => {
    const [row] = contractOfferRows({
      copies: [],
      originals: [contract({ runs: -1, quantity: 1 })],
      blueprintTypeID: ASTERO_BP,
      regionId: null,
    });
    expect(runsForPickedRow(row)).toBe(1);
  });

  it('starts a market BPO at 1 run', () => {
    const [row] = marketSellRows([order({ price: 7_500_000 })], JITA_44);
    expect(runsForPickedRow(row)).toBe(1);
  });

  it('leaves runs alone for an LP copy, whose run count the offer never states', () => {
    const [row] = lpOfferRows([lpMatch()], yours(10));
    expect(runsForPickedRow(row)).toBeNull();
  });
});

describe('isCurrentPick', () => {
  const [owned] = ownedTierRows([{ me: 0, te: 0, runs: -1 }]);
  const [market] = marketSellRows([order({ price: 7_500_000 })], JITA_44);

  it('matches an owned tier only when no price was forced with it', () => {
    expect(isCurrentPick(owned, { acquisitionTierOverride: { me: 0, te: 0 } })).toBe(true);
    expect(
      isCurrentPick(owned, { acquisitionTierOverride: { me: 0, te: 0 }, overridePrice: 7_500_000 })
    ).toBe(false);
  });

  it('matches a priced row on tier and price both, so two ME0/TE0 sources never both read selected', () => {
    expect(
      isCurrentPick(market, { acquisitionTierOverride: { me: 0, te: 0 }, overridePrice: 7_500_000 })
    ).toBe(true);
    expect(
      isCurrentPick(market, { acquisitionTierOverride: { me: 0, te: 0 }, overridePrice: 9_000_000 })
    ).toBe(false);
    expect(isCurrentPick(market, { acquisitionTierOverride: { me: 0, te: 0 } })).toBe(false);
  });

  it('matches nothing without an override', () => {
    expect(isCurrentPick(owned, undefined)).toBe(false);
    expect(isCurrentPick(market, { overridePrice: 7_500_000 })).toBe(false);
  });
});

describe('inventTierRows', () => {
  const quote = inventionQuote({
    baseProbability: 0.34,
    baseRuns: 10,
    skills: { science: [4, 4], encryption: 3 },
    datacores: [{ typeID: 20418, quantity: 8, unitPrice: 500_000 }],
    copyJobFee: 20_000,
    inventionJobFee: 500_000,
    decryptors: [
      {
        typeID: 2,
        name: 'Parity Decryptor',
        probabilityMultiplier: 1.5,
        me: 1,
        te: -2,
        runs: 3,
        unitPrice: 1_600_000,
      },
      {
        typeID: 1,
        name: 'Attainment Decryptor',
        probabilityMultiplier: 1.8,
        me: -1,
        te: 4,
        runs: 4,
        unitPrice: null,
      },
    ],
  });
  const rows = inventTierRows(quote);

  it('lists no decryptor first, then decryptors by name', () => {
    expect(rows.map((r) => r.decryptor?.name ?? null)).toEqual([
      null,
      'Attainment Decryptor',
      'Parity Decryptor',
    ]);
  });

  it('prices a row at its expected cost per copy, unpickable when unpriced', () => {
    expect(rows[0]).toMatchObject({ kind: 'invent', me: 2, te: 4, runs: 10, pickable: true });
    expect(rows[0]!.price).toBeCloseTo(quote.tiers[0]!.expectedCostPerCopy!, 6);
    expect(rows[1]).toMatchObject({ pickable: false, price: 0, expectedCostPerRun: null });
  });

  it('marks the lowest expected cost per run as cheapest', () => {
    const cheapest = cheapestInventRow(rows);
    const priced = rows.filter((r) => r.expectedCostPerRun !== null);
    expect(cheapest!.expectedCostPerRun).toBe(
      Math.min(...priced.map((r) => r.expectedCostPerRun!))
    );
  });

  it('writes the tier marked invented with its runs, no price, and sets the copy’s runs', () => {
    const patch = overridePatchFor(rows[2]!);
    expect(patch).toEqual({
      acquisitionTierOverride: { me: 3, te: 2, invented: { runs: 13 } },
      overridePrice: undefined,
    });
    expect(runsForPickedRow(rows[2]!)).toBe(13);
    expect(isCurrentPick(rows[2]!, patch)).toBe(true);
  });

  it('never reads an invent pick as a same-tier pick of another source, or the reverse', () => {
    const [owned] = ownedTierRows([{ me: 2, te: 4, runs: 10 }]);
    const inventPick = overridePatchFor(rows[0]!);
    expect(isCurrentPick(owned!, inventPick)).toBe(false);
    expect(isCurrentPick(rows[0]!, overridePatchFor(owned!))).toBe(false);
  });
});

describe('the spread of a picked original', () => {
  const override = { me: 0, te: 0, original: true };

  it('sets and clears the jobs on the picked override, leaving no empty key', () => {
    expect(withSpreadJobs(override, 5)).toEqual({
      acquisitionTierOverride: { ...override, spreadJobs: 5 },
    });
    const cleared = withSpreadJobs({ ...override, spreadJobs: 5 }, undefined);
    expect(cleared).toEqual({ acquisitionTierOverride: override });
    expect('spreadJobs' in cleared.acquisitionTierOverride!).toBe(false);
  });
});

describe('inventionPlanTierRow', () => {
  const model = {
    using: {
      decryptorTypeID: 5,
      name: 'Parity Decryptor',
      me: 3,
      te: 2,
      runs: 4,
      costPerCopy: 4_000_000,
      costPerRun: 1_000_000,
    },
  };

  it("prices the row at the plan's cost per copy and per run, at its decryptor's tier", () => {
    expect(inventionPlanTierRow({ id: 'inv', name: 'Ishtar Blueprint copy' }, model)).toEqual({
      kind: 'inventionPlan',
      planId: 'inv',
      planName: 'Ishtar Blueprint copy',
      decryptorName: 'Parity Decryptor',
      me: 3,
      te: 2,
      runs: 4,
      price: 4_000_000,
      perRun: 1_000_000,
      pickable: true,
    });
  });

  it('is not pickable while the plan has no price', () => {
    const unpriced = { using: { ...model.using, costPerCopy: null, costPerRun: null } };
    expect(inventionPlanTierRow({ id: 'inv', name: 'x' }, unpriced).pickable).toBe(false);
  });

  it('picks as an invented copy from that plan, read back by the plan and its price', () => {
    const row = inventionPlanTierRow({ id: 'inv', name: 'x' }, model);
    const patch = overridePatchFor(row);
    expect(patch).toEqual({
      acquisitionTierOverride: { me: 3, te: 2, invented: { runs: 4, planId: 'inv' } },
      overridePrice: 4_000_000,
    });
    expect(runsForPickedRow(row)).toBe(4);
    expect(isCurrentPick(row, patch)).toBe(true);
    expect(isCurrentPick({ ...row, price: 5_000_000 }, patch)).toBe(false);
    expect(isCurrentPick({ ...row, planId: 'other' }, patch)).toBe(false);
    expect(isCurrentPick({ ...row, runs: 5 }, patch)).toBe(false);
    const estimate = { ...row, kind: 'invent' as const };
    expect(isCurrentPick(estimate as never, patch)).toBe(false);
    expect(
      isCurrentPick(estimate as never, {
        acquisitionTierOverride: { me: 3, te: 2, invented: { runs: 4 } },
        overridePrice: 1,
      })
    ).toBe(true);
    expect(
      isCurrentPick(row, {
        acquisitionTierOverride: { me: 3, te: 2, invented: { runs: 4 } },
        overridePrice: 4_000_000,
      })
    ).toBe(false);
  });
});

describe('inventionPlanFor', () => {
  const plan = (id: string, blueprintTypeID: number, updatedAt: number, feedsPlanId?: string) =>
    ({
      id,
      blueprintTypeID,
      updatedAt,
      invention: { copyFirst: true, copiesWanted: 1, ...(feedsPlanId ? { feedsPlanId } : {}) },
    }) as never;

  it('prefers the Invention Plan that feeds this Build Plan, else the latest for the blueprint', () => {
    const latest = plan('latest', 2000, 3);
    const feeding = plan('feeds', 2000, 1, 'build');
    const other = plan('other', 3000, 9);
    expect(inventionPlanFor([latest, feeding, other], 2000, 'build')).toBe(feeding);
    expect(inventionPlanFor([latest, feeding, other], 2000, 'elsewhere')).toBe(latest);
    expect(inventionPlanFor([other], 2000, 'build')).toBeNull();
  });

  it('prefers the Invention Plan the blueprint was picked from', () => {
    const latest = plan('latest', 2000, 3);
    const feeding = plan('feeds', 2000, 1, 'build');
    const picked = plan('picked', 2000, 0);
    expect(inventionPlanFor([latest, feeding, picked], 2000, 'build', 'picked')).toBe(picked);
    expect(inventionPlanFor([latest, feeding], 2000, 'build', 'gone')).toBe(feeding);
  });
});
