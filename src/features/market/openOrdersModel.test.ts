import { MINUTE_MS } from '@/lib/age';
import { describe, expect, it } from 'vitest';
import {
  buildOpenOrderRows,
  compareOpenOrderRowsWorstFirst,
  orderGroupKey,
  needsAttentionCount,
  notCheckedCount,
  openOrderProblemCounts,
  ownOrderIdSet,
  type BuildRowsInput,
  type OpenOrderRow,
  type CharacterSkills,
  type StructureCompetitor,
} from './openOrdersModel';
import type { OpenOrdersSnapshot, CharacterOpenOrders } from './openOrdersData';
import type { OrderCostBasis } from './orderCostBasis';
import type { MarketOrder } from '@/esi/endpoints';
import type { CompetingOrder } from '@/engine/market/undercut';
import { ORDER_PROBLEMS, type OrderProblem } from '@/engine/market/orderProblems';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';

const ZERO_SKILLS: CharacterSkills = {
  accountingLevel: 0,
  brokerRelationsLevel: 0,
  advancedBrokerRelationsLevel: 0,
  modifiers: NO_CHARACTER_MODIFIERS,
};

const NOW = new Date('2026-09-06T00:00:00Z').getTime();

function makeOrder(overrides: Partial<MarketOrder> = {}): MarketOrder {
  return {
    order_id: 1,
    type_id: 100,
    region_id: 10000002,
    location_id: 60003760,
    is_corporation: false,
    price: 1000,
    volume_remain: 5,
    volume_total: 10,
    issued: '2026-09-01T00:00:00Z',
    duration: 90,
    range: 'region',
    ...overrides,
  };
}

function makeEntry(overrides: Partial<CharacterOpenOrders> = {}): CharacterOpenOrders {
  return {
    characterId: 1,
    characterName: 'Ryn Vashti',
    orders: [makeOrder()],
    fetchedAt: NOW,
    fromCache: false,
    needsReauth: false,
    ...overrides,
  };
}

function makeSnapshot(
  entries: CharacterOpenOrders[],
  skipped: OpenOrdersSnapshot['skipped'] = []
): OpenOrdersSnapshot {
  return { entries, skipped };
}

function baseInput(overrides: Partial<BuildRowsInput> = {}): BuildRowsInput {
  return {
    snapshot: makeSnapshot([makeEntry()]),
    typeNames: new Map([[100, 'Tritanium']]),
    stationPrices: new Map(),
    costBases: new Map(),
    skillsByCharacter: new Map([[1, ZERO_SKILLS]]),
    now: NOW,
    ...overrides,
  };
}

function firstRow(input: BuildRowsInput): OpenOrderRow {
  const rows = buildOpenOrderRows(input);
  expect(rows).toHaveLength(1);
  return rows[0];
}

function deepEntry(
  competitors: readonly CompetingOrder[],
  truncated = false
): { competitors: readonly CompetingOrder[]; truncated: boolean } {
  return { competitors, truncated };
}

function structureEntry(
  competitors: readonly StructureCompetitor[],
  truncated = false
): { competitors: readonly StructureCompetitor[]; truncated: boolean } {
  return { competitors, truncated };
}

describe('buildOpenOrderRows — station tier', () => {
  it('is not beaten when the aggregate best price equals my own sell price (the trap)', () => {
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 1000, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
      })
    );
    expect(row.station.beatsMe).toBe(false);
    expect(row.station.bestPrice).toBe(1000);
    expect(row.station.gapIsk).toBe(0);
  });

  it('is beaten when a rival sell is strictly lower', () => {
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
      })
    );
    expect(row.station.beatsMe).toBe(true);
    expect(row.station.gapIsk).toBe(100);
    expect(row.station.gapPct).toBeCloseTo(10);
  });

  it('is beaten on a buy order when a rival buy is strictly higher', () => {
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([
          makeEntry({ orders: [makeOrder({ is_buy_order: true, price: 1000 })] }),
        ]),
        stationPrices: new Map([
          ['60003760:100', { sellMin: null, buyMax: 1100, sellVolume: 0, buyVolume: 5 }],
        ]),
      })
    );
    expect(row.station.beatsMe).toBe(true);
    expect(row.station.gapIsk).toBe(100);
  });

  it('is not beaten on a buy order when a rival buy equals mine', () => {
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([
          makeEntry({ orders: [makeOrder({ is_buy_order: true, price: 1000 })] }),
        ]),
        stationPrices: new Map([
          ['60003760:100', { sellMin: null, buyMax: 1000, sellVolume: 0, buyVolume: 5 }],
        ]),
      })
    );
    expect(row.station.beatsMe).toBe(false);
  });

  it('treats a missing stationPrices entry as no data, not zero', () => {
    const row = firstRow(baseInput({ stationPrices: new Map() }));
    expect(row.station).toEqual({ bestPrice: null, beatsMe: false, gapIsk: 0, gapPct: 0 });
  });

  it('treats a null sellMin field (present entry, no sell side) same as missing', () => {
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: null, buyMax: 500, sellVolume: 0, buyVolume: 5 }],
        ]),
      })
    );
    expect(row.station.bestPrice).toBeNull();
    expect(row.station.beatsMe).toBe(false);
  });

  it('guards a non-positive own price when computing gapPct', () => {
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([makeEntry({ orders: [makeOrder({ price: 0 })] })]),
        stationPrices: new Map([
          ['60003760:100', { sellMin: -5, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
      })
    );
    expect(row.station.gapPct).toBe(0);
  });

  it('treats a missing is_buy_order field as a sell order', () => {
    const order = makeOrder({ price: 1000 });
    delete order.is_buy_order;
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([makeEntry({ orders: [order] })]),
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
      })
    );
    expect(row.isBuyOrder).toBe(false);
    expect(row.station.beatsMe).toBe(true);
  });
});

describe('buildOpenOrderRows — competition not checked (prices unreachable)', () => {
  it('flags a row whose station was never priced, instead of reading it as healthy', () => {
    const row = firstRow(baseInput({ stationPrices: new Map() }));
    expect(row.competitionUnchecked).toBe(true);
  });

  it('does not flag a station that was priced but has no orders on my side', () => {
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: null, buyMax: null, sellVolume: 0, buyVolume: 0 }],
        ]),
      })
    );
    expect(row.competitionUnchecked).toBe(false);
  });

  it('does not flag a row whose deep book was read, even with no station price', () => {
    const row = firstRow(
      baseInput({
        stationPrices: new Map(),
        deepCompetition: new Map([[1, { competitors: [], truncated: false }]]),
      })
    );
    expect(row.competitionUnchecked).toBe(false);
  });

  it('does not count an unchecked row as needing attention merely for being unchecked', () => {
    const rows = buildOpenOrderRows(baseInput({ stationPrices: new Map() }));
    expect(rows[0].competitionUnchecked).toBe(true);
    expect(rows[0].problem).toBe('healthy');
    expect(needsAttentionCount(rows)).toBe(0);
  });
});

describe('buildOpenOrderRows — campaign turn-ins', () => {
  const STATION = new Map([
    ['60003760:100', { sellMin: 1000, buyMax: 900, sellVolume: 5, buyVolume: 5 }],
  ]);

  it('files a sell order under turnInPays when the Turn-in Reward each beats its price', () => {
    const row = firstRow(
      baseInput({ stationPrices: STATION, turnInPerItem: new Map([[100, 1500]]) })
    );
    expect(row.turnInEach).toBe(1500);
    expect(row.problem).toBe('turnInPays');
    expect(row.problems).toEqual(['turnInPays']);
  });

  it('stays healthy when the reward does not beat the price', () => {
    const row = firstRow(
      baseInput({ stationPrices: STATION, turnInPerItem: new Map([[100, 1000]]) })
    );
    expect(row.turnInEach).toBe(1000);
    expect(row.problem).toBe('healthy');
  });

  it('keeps a buy order on its own state while carrying the reward', () => {
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([
          makeEntry({ orders: [makeOrder({ is_buy_order: true, price: 900 })] }),
        ]),
        stationPrices: STATION,
        turnInPerItem: new Map([[100, 1500]]),
      })
    );
    expect(row.turnInEach).toBe(1500);
    expect(row.problem).toBe('healthy');
  });

  it('carries no reward for an item with no Active turn-in', () => {
    const row = firstRow(baseInput({ stationPrices: STATION, turnInPerItem: new Map() }));
    expect(row.turnInEach).toBeUndefined();
    expect(row.problem).toBe('healthy');
  });

  it('never counts a turnInPays order as needing attention', () => {
    const rows = buildOpenOrderRows(
      baseInput({ stationPrices: STATION, turnInPerItem: new Map([[100, 1500]]) })
    );
    expect(rows[0].problem).toBe('turnInPays');
    expect(needsAttentionCount(rows)).toBe(0);
  });
});

describe('notCheckedCount', () => {
  it('counts only unchecked rows that would otherwise read healthy', () => {
    const base = firstRow(baseInput({ stationPrices: new Map() }));
    const rows: OpenOrderRow[] = [
      base,
      { ...base, orderId: 2, competitionUnchecked: false },
      { ...base, orderId: 3, problem: 'expiringOrStale', problems: ['expiringOrStale'] },
    ];
    expect(notCheckedCount(rows)).toBe(1);
  });
});

describe('buildOpenOrderRows — worstScope and deep undercut', () => {
  it('is null when neither station nor deep check beats me', () => {
    const row = firstRow(baseInput());
    expect(row.worstScope).toBeNull();
    expect(row.deepUndercut).toBeNull();
  });

  it('falls back to station when the deep check has not run', () => {
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
      })
    );
    expect(row.deepUndercut).toBeNull();
    expect(row.worstScope).toBe('station');
  });

  it('lets a clean deep result clear a rival the price summary still reports', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry([
          {
            orderId: 1,
            price: 1000,
            locationId: 60003760,
            systemId: 30000142,
            volumeRemain: 5,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
        deepCompetition,
      })
    );
    expect(row.station).toEqual({ bestPrice: 1000, beatsMe: false, gapIsk: 0, gapPct: 0 });
    expect(row.deepUndercut).not.toBeNull();
    expect(row.deepUndercut?.worst).toBeNull();
    expect(row.worstScope).toBeNull();
  });

  it('takes the station price from the live book over the older aggregate', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry([
          {
            orderId: 2,
            price: 900,
            locationId: 60003760,
            systemId: 30000142,
            volumeRemain: 5,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 950, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
        deepCompetition,
      })
    );
    expect(row.station).toEqual({ bestPrice: 900, beatsMe: true, gapIsk: 100, gapPct: 10 });
  });

  it.each([
    [900, 950, 900],
    [950, 900, 900],
  ])(
    'keeps the better price of a truncated book (%d) and the aggregate (%d)',
    (bookPrice, aggregatePrice, expected) => {
      const deepCompetition = new Map([
        [
          1,
          deepEntry(
            [
              {
                orderId: 2,
                price: bookPrice,
                locationId: 60003760,
                systemId: 30000142,
                volumeRemain: 5,
                isBuyOrder: false,
              },
            ],
            true
          ),
        ],
      ]);
      const row = firstRow(
        baseInput({
          stationPrices: new Map([
            [
              '60003760:100',
              { sellMin: aggregatePrice, buyMax: null, sellVolume: 5, buyVolume: 0 },
            ],
          ]),
          deepCompetition,
        })
      );
      expect(row.station.bestPrice).toBe(expected);
    }
  );

  it('falls back to station when a clean deep result was TRUNCATED and station.beatsMe is true — a partial book is not proof of a clean order', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry(
          [
            {
              orderId: 1,
              price: 1000,
              locationId: 60003760,
              systemId: 30000142,
              volumeRemain: 5,
              isBuyOrder: false,
            },
          ],
          true
        ),
      ],
    ]);
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
        deepCompetition,
      })
    );
    expect(row.station.beatsMe).toBe(true);
    expect(row.deepUndercut?.worst).toBeNull();
    expect(row.worstScope).toBe('station');
  });

  it('keeps worstScope null for the identical clean deep result when it was NOT truncated (control case)', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry(
          [
            {
              orderId: 1,
              price: 1000,
              locationId: 60003760,
              systemId: 30000142,
              volumeRemain: 5,
              isBuyOrder: false,
            },
          ],
          false
        ),
      ],
    ]);
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
        deepCompetition,
      })
    );
    expect(row.station.beatsMe).toBe(false);
    expect(row.deepUndercut?.worst).toBeNull();
    expect(row.worstScope).toBeNull();
  });

  it('still trusts a rival a truncated deep result actually found, over the station tier', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry(
          [
            {
              orderId: 1,
              price: 1000,
              locationId: 60003760,
              systemId: 30000142,
              volumeRemain: 5,
              isBuyOrder: false,
            },
            {
              orderId: 2,
              price: 950,
              locationId: 60003760,
              systemId: 30000142,
              volumeRemain: 3,
              isBuyOrder: false,
            },
          ],
          true
        ),
      ],
    ]);
    const row = firstRow(baseInput({ deepCompetition }));
    expect(row.worstScope).toBe('station');
    expect(row.deepUndercut?.worst?.price).toBe(950);
  });

  it('reports the deep result worst scope when it beats me', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry([
          {
            orderId: 1,
            price: 1000,
            locationId: 60003760,
            systemId: 30000142,
            volumeRemain: 5,
            isBuyOrder: false,
          },
          {
            orderId: 2,
            price: 800,
            locationId: 60003761,
            systemId: 30000144,
            volumeRemain: 3,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(baseInput({ deepCompetition }));
    expect(row.worstScope).toBe('region');
    expect(row.deepUndercut?.worst?.scope).toBe('region');
  });

  it('derives systemId via locationId match when my own orderId is absent from the fetched book', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry([
          {
            orderId: 99,
            price: 1100,
            locationId: 60003760,
            systemId: 30000142,
            volumeRemain: 2,
            isBuyOrder: false,
          },
          {
            orderId: 98,
            price: 900,
            locationId: 60003761,
            systemId: 30000142,
            volumeRemain: 4,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(baseInput({ deepCompetition }));
    expect(row.deepUndercut?.byScope.system).not.toBeUndefined();
    expect(row.worstScope).toBe('system');
  });

  it('leaves the system scope unchecked (absent, not null) when systemId cannot be derived at all', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry([
          {
            orderId: 42,
            price: 900,
            locationId: 60003761,
            systemId: 30000144,
            volumeRemain: 4,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(baseInput({ deepCompetition }));
    expect(row.deepUndercut).not.toBeNull();
    expect('system' in (row.deepUndercut?.byScope ?? {})).toBe(false);
    expect(row.worstScope).toBe('region');
  });

  it('is null (not an empty array outcome) when deepCompetition has no entry for this order at all', () => {
    const row = firstRow(baseInput({ deepCompetition: new Map() }));
    expect(row.deepUndercut).toBeNull();
  });
});

describe('buildOpenOrderRows — structure market competition (issue #538)', () => {
  it('folds a same-item rival from the structure order book into worstScope as station', () => {
    const structureCompetition = new Map([
      [
        60003760,
        structureEntry([
          {
            orderId: 2,
            typeId: 100,
            price: 950,
            locationId: 60003760,
            systemId: 30000142,
            volumeRemain: 3,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(baseInput({ structureCompetition }));
    expect(row.worstScope).toBe('station');
    expect(row.deepUndercut?.byScope.station?.price).toBe(950);
  });

  it('drops a structure-book rival for a different item at the same location', () => {
    const structureCompetition = new Map([
      [
        60003760,
        structureEntry([
          {
            orderId: 2,
            typeId: 100,
            price: 1,
            locationId: 60003760,
            systemId: 30000142,
            volumeRemain: 3,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([makeEntry({ orders: [makeOrder({ type_id: 200 })] })]),
        typeNames: new Map([[200, 'Pyerite']]),
        structureCompetition,
      })
    );
    expect(row.worstScope).toBeNull();
  });

  it('runs the deep check (non-null deepUndercut) from structure data alone, with no region fetch at all', () => {
    const structureCompetition = new Map([[60003760, structureEntry([])]]);
    const row = firstRow(baseInput({ structureCompetition }));
    expect(row.deepUndercut).not.toBeNull();
    expect(row.deepUndercut?.byScope.station).toBeNull();
    expect(row.worstScope).toBeNull();
  });

  it('is null when structureCompetition has no entry for this order’s location at all', () => {
    const row = firstRow(baseInput({ structureCompetition: new Map() }));
    expect(row.deepUndercut).toBeNull();
  });

  it('merges structure and region rivals into one deep result, worst price wins', () => {
    const deepCompetition = new Map([
      [
        1,
        deepEntry([
          {
            orderId: 3,
            price: 990,
            locationId: 60003761,
            systemId: 30000144,
            volumeRemain: 1,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const structureCompetition = new Map([
      [
        60003760,
        structureEntry([
          {
            orderId: 2,
            typeId: 100,
            price: 950,
            locationId: 60003760,
            systemId: 30000142,
            volumeRemain: 3,
            isBuyOrder: false,
          },
        ]),
      ],
    ]);
    const row = firstRow(baseInput({ deepCompetition, structureCompetition }));
    expect(row.worstScope).toBe('station');
    expect(row.deepUndercut?.byScope.station?.price).toBe(950);
    expect(row.deepUndercut?.byScope.region?.price).toBe(950);
  });
});

describe('buildOpenOrderRows — frequentlyUndercut (issue #1018)', () => {
  function samples(count: number, problem: OrderProblem) {
    return Array.from({ length: count }, (_, i) => ({
      at: NOW - (count - i) * 5 * MINUTE_MS,
      problem,
    }));
  }

  it('flags a currently-healthy order whose history is majority-undercut', () => {
    const row = firstRow(
      baseInput({ problemSamples: new Map([[1, samples(12, 'undercutStation')]]) })
    );
    expect(row.problem).toBe('healthy');
    expect(row.frequentlyUndercut).toBe(true);
  });

  it('leaves an order with too short a history unflagged', () => {
    const row = firstRow(
      baseInput({ problemSamples: new Map([[1, samples(3, 'undercutStation')]]) })
    );
    expect(row.frequentlyUndercut).toBe(false);
  });

  it('never flags an order whose current problem is already worse than healthy', () => {
    const row = firstRow(
      baseInput({
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
        problemSamples: new Map([[1, samples(12, 'undercutStation')]]),
      })
    );
    expect(row.problem).toBe('undercutStation');
    expect(row.frequentlyUndercut).toBe(false);
  });

  it('is false when no history has been read at all', () => {
    expect(firstRow(baseInput()).frequentlyUndercut).toBe(false);
  });
});

describe('buildOpenOrderRows — cost basis and floor', () => {
  const costBases = new Map<number, OrderCostBasis>([
    [1, { unitCost: 500, runId: 'run-1', runQuantity: 10, materialCost: 4000, jobFee: 1000 }],
  ]);

  it('computes belowFloor only for a sell order priced under its floor', () => {
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([makeEntry({ orders: [makeOrder({ price: 501 })] })]),
        costBases,
      })
    );
    expect(row.floor).not.toBeNull();
    expect(row.belowFloor).toBe(true);
  });

  it('does not mark belowFloor a sell order priced between its fill and relist floors, since it still sells at a profit', () => {
    const input = (price: number) =>
      baseInput({
        snapshot: makeSnapshot([makeEntry({ orders: [makeOrder({ price })] })]),
        costBases,
      });
    const { fill, relist } = firstRow(input(501)).floor!;
    const row = firstRow(input((fill + relist) / 2));
    expect(row.belowFloor).toBe(false);
  });

  it('never marks a buy order belowFloor even if the price is under the sell floor', () => {
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([
          makeEntry({ orders: [makeOrder({ is_buy_order: true, price: 501 })] }),
        ]),
        costBases,
      })
    );
    expect(row.belowFloor).toBe(false);
  });

  it('has no floor and belowFloor === false with no cost basis, never a guessed floor', () => {
    const row = firstRow(baseInput());
    expect(row.floor).toBeNull();
    expect(row.costBasis).toBeNull();
    expect(row.belowFloor).toBe(false);
  });

  it('has no floor when a cost basis exists but the character has no skills entry', () => {
    const row = firstRow(
      baseInput({
        costBases,
        skillsByCharacter: new Map(),
      })
    );
    expect(row.floor).toBeNull();
    expect(row.belowFloor).toBe(false);
  });

  it('spreads the 100 ISK minimum broker fee across the order volume_remain, not per unit', () => {
    const cheapCostBases = new Map<number, OrderCostBasis>([
      [1, { unitCost: 10, runId: 'run-1', runQuantity: 10, materialCost: 40, jobFee: 10 }],
    ]);
    const smallStack = firstRow(
      baseInput({
        snapshot: makeSnapshot([makeEntry({ orders: [makeOrder({ volume_remain: 1 })] })]),
        costBases: cheapCostBases,
      })
    );
    const bigStack = firstRow(
      baseInput({
        snapshot: makeSnapshot([makeEntry({ orders: [makeOrder({ volume_remain: 10_000 })] })]),
        costBases: cheapCostBases,
      })
    );
    expect(smallStack.floor).not.toBeNull();
    expect(bigStack.floor).not.toBeNull();
    expect(smallStack.floor!.relist).toBeGreaterThan(100);
    expect(bigStack.floor!.relist).toBeLessThan(15);
  });
});

describe('buildOpenOrderRows — misc fields', () => {
  it('falls back typeName to Type #<id> when unresolved', () => {
    const row = firstRow(baseInput({ typeNames: new Map() }));
    expect(row.typeName).toBe('Type #100');
  });

  it('leaves stationName null when unresolved (player structure)', () => {
    const row = firstRow(baseInput());
    expect(row.stationName).toBeNull();
  });

  it('resolves stationName when provided', () => {
    const row = firstRow(baseInput({ stationNames: new Map([[60003760, 'Jita IV - Moon 4']]) }));
    expect(row.stationName).toBe('Jita IV - Moon 4');
  });

  it('computes iskTiedUp as price x volumeRemain', () => {
    const row = firstRow(
      baseInput({
        snapshot: makeSnapshot([
          makeEntry({ orders: [makeOrder({ price: 100, volume_remain: 7 })] }),
        ]),
      })
    );
    expect(row.iskTiedUp).toBe(700);
  });

  it('produces no rows and does not throw for a skipped character', () => {
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot: makeSnapshot([], [{ characterId: 2, name: 'Alt Two' }]),
      })
    );
    expect(rows).toEqual([]);
  });

  it('flattens rows from every character into one array', () => {
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot: makeSnapshot([
          makeEntry({ characterId: 1, orders: [makeOrder({ order_id: 1 })] }),
          makeEntry({
            characterId: 2,
            characterName: 'Alt Two',
            orders: [makeOrder({ order_id: 2 })],
          }),
        ]),
        skillsByCharacter: new Map([
          [1, ZERO_SKILLS],
          [2, ZERO_SKILLS],
        ]),
      })
    );
    expect(rows.map((r) => r.characterId).sort()).toEqual([1, 2]);
  });
});

describe('sorting, filing, counting', () => {
  it('sorts worst-problem-first, then by iskTiedUp descending, then by orderId', () => {
    const snapshot = makeSnapshot([
      makeEntry({
        orders: [
          makeOrder({
            order_id: 10,
            price: 100,
            volume_remain: 1,
            issued: '2026-09-01T00:00:00Z',
            duration: 90,
          }),
          makeOrder({ order_id: 20, price: 1000, volume_remain: 1, duration: 5 }),
          makeOrder({ order_id: 30, price: 500, volume_remain: 1, duration: 5 }),
        ],
      }),
    ]);
    const rows = buildOpenOrderRows(baseInput({ snapshot }));
    expect(rows.map((r) => r.orderId)).toEqual([20, 30, 10]);
  });

  it('does not mutate the input array when sorting', () => {
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot: makeSnapshot([
          makeEntry({ orders: [makeOrder({ order_id: 1 }), makeOrder({ order_id: 2 })] }),
        ]),
      })
    );
    const copy = [...rows];
    const sorted = [...rows].sort(compareOpenOrderRowsWorstFirst);
    expect(rows).toEqual(copy);
    expect(sorted.map((r) => r.orderId)).toEqual(rows.map((r) => r.orderId));
  });

  it('files an unchecked healthy order under Not checked, apart from the checked Healthy ones', () => {
    const snapshot = makeSnapshot([
      makeEntry({
        orders: [
          makeOrder({ order_id: 1, duration: 90 }),
          makeOrder({ order_id: 2, duration: 90, type_id: 101 }),
        ],
      }),
    ]);
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot,
        typeNames: new Map([
          [100, 'Tritanium'],
          [101, 'Pyerite'],
        ]),
        stationPrices: new Map([
          ['60003760:100', { sellMin: null, buyMax: null, sellVolume: 0, buyVolume: 0 }],
        ]),
      })
    );
    expect(rows.map((r) => [r.orderId, orderGroupKey(r)])).toEqual([
      [1, 'healthy'],
      [2, 'notChecked'],
    ]);
  });

  it('counts across problems (not problem) and includes every OrderProblem key, even at 0', () => {
    const rows = buildOpenOrderRows(baseInput());
    const counts = openOrderProblemCounts(rows);
    expect(Object.keys(counts).sort()).toEqual([...ORDER_PROBLEMS].sort());
    expect(counts.healthy).toBe(1);
    expect(counts.belowFloor).toBe(0);
  });

  it('needsAttentionCount excludes healthy rows only', () => {
    const snapshot = makeSnapshot([
      makeEntry({
        orders: [makeOrder({ order_id: 1, duration: 90 }), makeOrder({ order_id: 2, duration: 5 })],
      }),
    ]);
    const rows = buildOpenOrderRows(baseInput({ snapshot }));
    expect(needsAttentionCount(rows)).toBe(1);
  });
});

describe('buildOpenOrderRows — player-structure broker fee (issue #2911)', () => {
  const STRUCTURE_ID = 1000000000001;
  const costBases = new Map([
    [1, { unitCost: 500, runId: 'run-1', runQuantity: 10, materialCost: 4000, jobFee: 1000 }],
  ]);
  const at = (overrides: Partial<BuildRowsInput> = {}) =>
    baseInput({
      snapshot: makeSnapshot([
        makeEntry({
          orders: [
            makeOrder({ location_id: STRUCTURE_ID, volume_remain: 5000, volume_total: 5000 }),
          ],
        }),
      ]),
      costBases,
      ...overrides,
    });

  it('keeps NPC rules while the structure has no fee set', () => {
    const unset = firstRow(at());
    const unrelated = firstRow(at({ structureFees: { 999: 5 } }));
    expect(unrelated.floor?.relist).toBe(unset.floor?.relist);
  });

  it('raises only the relist floor once the structure fee is set', () => {
    const npc = firstRow(at());
    const set = firstRow(at({ structureFees: { [STRUCTURE_ID]: 5 } }));
    expect(set.floor!.relist).toBeGreaterThan(npc.floor!.relist);
    expect(set.floor!.fill).toBe(npc.floor!.fill);
  });

  it('treats an explicit 0% owner fee as set (SCC surcharge only)', () => {
    const npc = firstRow(at());
    const zero = firstRow(at({ structureFees: { [STRUCTURE_ID]: 0 } }));
    expect(zero.floor!.relist).not.toBe(npc.floor!.relist);
  });
});

describe('ownOrderIdSet', () => {
  it('collects order ids across every character', () => {
    const snapshot = {
      entries: [
        { characterId: 1, orders: [{ order_id: 10 }, { order_id: 11 }] },
        { characterId: 2, orders: [{ order_id: 20 }] },
      ],
      skipped: [],
    } as unknown as OpenOrdersSnapshot;
    expect([...ownOrderIdSet(snapshot)].sort()).toEqual([10, 11, 20]);
  });

  it('is empty for an empty snapshot', () => {
    expect(ownOrderIdSet({ entries: [], skipped: [] }).size).toBe(0);
  });
});

describe('buildOpenOrderRows — own alt rivals', () => {
  const alt = makeEntry({
    characterId: 2,
    characterName: 'Alt Two',
    orders: [makeOrder({ order_id: 2, price: 900 })],
  });
  const mine = makeEntry({ orders: [makeOrder({ order_id: 1, price: 1000 })] });
  const rowOf = (rows: OpenOrderRow[], id: number) => rows.find((r) => r.orderId === id)!;

  it('station tier: a best price equal to an own alt order is healthy and names the alt', () => {
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot: makeSnapshot([mine, alt]),
        skillsByCharacter: new Map([
          [1, ZERO_SKILLS],
          [2, ZERO_SKILLS],
        ]),
        stationPrices: new Map([
          ['60003760:100', { sellMin: 900, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
      })
    );
    const row = rowOf(rows, 1);
    expect(row.station.beatsMe).toBe(false);
    expect(row.problem).toBe('healthy');
    expect(row.ownRival).toEqual({ characterName: 'Alt Two', price: 900 });
  });

  it('station tier: a best price below every own order still flags', () => {
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot: makeSnapshot([mine, alt]),
        skillsByCharacter: new Map([
          [1, ZERO_SKILLS],
          [2, ZERO_SKILLS],
        ]),
        stationPrices: new Map([
          ['60003760:100', { sellMin: 800, buyMax: null, sellVolume: 5, buyVolume: 0 }],
        ]),
      })
    );
    expect(rowOf(rows, 1).station.beatsMe).toBe(true);
    expect(rowOf(rows, 1).ownRival).toBeUndefined();
  });

  it('deep tier: a cheaper order from a loaded alt is not a rival', () => {
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot: makeSnapshot([mine, alt]),
        skillsByCharacter: new Map([
          [1, ZERO_SKILLS],
          [2, ZERO_SKILLS],
        ]),
        deepCompetition: new Map([
          [
            1,
            deepEntry([
              {
                orderId: 2,
                price: 900,
                locationId: 60003760,
                systemId: 30000142,
                volumeRemain: 5,
                isBuyOrder: false,
              },
            ]),
          ],
        ]),
      })
    );
    const row = rowOf(rows, 1);
    expect(row.deepUndercut?.worst).toBeNull();
    expect(row.problem).toBe('healthy');
    expect(row.ownRival).toEqual({ characterName: 'Alt Two', price: 900 });
  });

  it('deep tier: a real competitor still flags beside the alt', () => {
    const rows = buildOpenOrderRows(
      baseInput({
        snapshot: makeSnapshot([mine, alt]),
        skillsByCharacter: new Map([
          [1, ZERO_SKILLS],
          [2, ZERO_SKILLS],
        ]),
        deepCompetition: new Map([
          [
            1,
            deepEntry([
              {
                orderId: 2,
                price: 900,
                locationId: 60003760,
                systemId: 30000142,
                volumeRemain: 5,
                isBuyOrder: false,
              },
              {
                orderId: 77,
                price: 950,
                locationId: 60003760,
                systemId: 30000142,
                volumeRemain: 5,
                isBuyOrder: false,
              },
            ]),
          ],
        ]),
      })
    );
    expect(rowOf(rows, 1).deepUndercut?.worst?.price).toBe(950);
    expect(rowOf(rows, 1).problem).toBe('undercutStation');
  });
});
