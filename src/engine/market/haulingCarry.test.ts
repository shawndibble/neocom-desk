import { describe, expect, it } from 'vitest';
import type { CargoHold } from './cargoHolds';
import {
  editLines,
  planCarry,
  type CarryInput,
  type CarryLine,
  type CarryRow,
  type LegEdits,
  type LineOverride,
} from './haulingCarry';
import { HOME } from './haulingLoop';
import { planTrip, postsOrder, type TripCandidate } from './haulingPlan';

const FEES = {
  accountingLevel: 5,
  brokerRelationsLevel: 4,
  standing: { factionStanding: 0, corpStanding: 0 },
};

function row(
  typeId: number,
  over: Partial<TripCandidate> = {},
  profitPerUnit = 40,
  suggestedUnits = 1000
): CarryRow {
  return {
    profitPerUnit,
    suggestedUnits,
    candidate: {
      typeId,
      name: `Item ${typeId}`,
      unitVolumeM3: 1,
      buyLadder: [{ price: 100, units: 100_000, orders: 1 }],
      expectedPrice: 150,
      demandCapUnits: 1000,
      ...over,
    },
  };
}

const hold = (capacityM3: number): CargoHold[] => [{ kind: 'general', capacityM3 }];

function input(lanes: Record<string, CarryRow[]>, over: Partial<CarryInput> = {}): CarryInput {
  return {
    path: ['a', 'b', 'c'],
    hubs: new Set(['a', 'b', 'c']),
    lane: (from, to) => {
      expect(from).not.toBe(to);
      return lanes[`${from}>${to}`] ?? [];
    },
    jumps: () => 5,
    holds: hold(1000),
    budget: null,
    fees: FEES,
    ...over,
  };
}

describe('planCarry', () => {
  it('plans one leg exactly as a One way Trip Plan when only the next hub is a target', () => {
    const rows = [row(1, { demandCapUnits: 600 }), row(2, { unitVolumeM3: 2 })];
    const [leg] = planCarry(input({ 'a>b': rows }, { path: ['a', 'b'] }));
    const trip = planTrip({
      candidates: rows.map((r) => r.candidate),
      holds: hold(1000),
      budgetIsk: null,
      fees: FEES,
      overrides: new Map(),
    });
    expect(leg!.profit).toBeCloseTo(trip.totals.profit);
    expect(leg!.cost).toBeCloseTo(trip.totals.cost);
    expect(leg!.bought.map((l) => [l.typeId, l.quantity, l.sellAt])).toEqual(
      trip.lines.filter((l) => l.quantity > 0).map((l) => [l.typeId, l.quantity, 'b'])
    );
  });

  it('sells an item at the later hub that pays more per m³ per jump, once', () => {
    const [leg] = planCarry(
      input({ 'a>b': [row(1, {}, 40)], 'a>c': [row(1, { expectedPrice: 300 }, 100)] })
    );
    expect(leg!.bought.map((l) => [l.typeId, l.sellAt])).toEqual([[1, 'c']]);
    const [near] = planCarry(
      input({ 'a>b': [row(1, {}, 40)], 'a>c': [row(1, { expectedPrice: 300 }, 70)] })
    );
    expect(near!.bought.map((l) => l.sellAt)).toEqual(['b']);
  });

  it('keeps a far item aboard and in the hold on every leg until it sells', () => {
    const legs = planCarry(
      input({
        'a>c': [row(1, { unitVolumeM3: 10, demandCapUnits: 50 })],
        'b>c': [row(2, { demandCapUnits: 2000 })],
      })
    );
    expect(legs[0]!.bought).toMatchObject([{ typeId: 1, quantity: 50, buyAt: 'a', sellAt: 'c' }]);
    expect(legs[1]!.carriedIn).toMatchObject([{ typeId: 1, quantity: 50 }]);
    expect(legs[1]!.bought).toMatchObject([{ typeId: 2, quantity: 500 }]);
    expect(legs[1]!.holds).toEqual([{ kind: 'general', capacityM3: 1000, usedM3: 1000 }]);
  });

  it('reuses the space a sale frees at a hub for what it buys there', () => {
    const legs = planCarry(
      input({
        'a>b': [row(1, { unitVolumeM3: 10, demandCapUnits: 100 })],
        'b>c': [row(2, { demandCapUnits: 1000 })],
      })
    );
    expect(legs[1]!.carriedIn).toEqual([]);
    expect(legs[1]!.bought).toMatchObject([{ typeId: 2, quantity: 1000 }]);
  });

  it('buys nothing at a hub when what it carries on fills every hold', () => {
    const legs = planCarry(
      input({
        'a>c': [row(1, { unitVolumeM3: 10, demandCapUnits: 100 })],
        'b>c': [row(2)],
      })
    );
    expect(legs[1]!.bought).toEqual([]);
    expect(legs[1]!.binding).toBe('space');
  });

  it('shares one hub’s demand between two hubs that sell the same item into it', () => {
    const legs = planCarry(
      input({
        'a>c': [row(5, { demandCapUnits: 30 }, 40, 30)],
        'b>c': [row(5, { demandCapUnits: 30 }, 40, 30)],
      })
    );
    expect(legs[0]!.bought).toMatchObject([{ quantity: 30 }]);
    expect(legs[1]!.bought).toEqual([]);
  });

  it('shares one hub’s buy orders between two hubs that sell the same item into them', () => {
    const instant = {
      demandCapUnits: null,
      destBuyLadder: [
        { price: 150, units: 30, orders: 1 },
        { price: 140, units: 30, orders: 1 },
      ],
    };
    const legs = planCarry(
      input({ 'a>c': [row(5, instant, 40, 60)], 'b>c': [row(5, instant, 40, 60)] })
    );
    expect(legs[0]!.bought).toMatchObject([{ quantity: 60 }]);
    expect(legs[1]!.bought).toEqual([]);
  });

  it('spends Max spend where it buys, so later hubs get only what earlier ones left', () => {
    const legs = planCarry(
      input(
        { 'a>c': [row(1, { demandCapUnits: 20 })], 'b>c': [row(2, { demandCapUnits: 20 })] },
        { budget: 3000 }
      )
    );
    expect(legs[0]!.cost).toBe(2000);
    expect(legs[1]!.cost).toBe(1000);
  });

  it('is still limited by Max spend and demand with no ship set', () => {
    const legs = planCarry(
      input({ 'a>c': [row(1, { demandCapUnits: 20 })] }, { holds: null, budget: 1000 })
    );
    expect(legs[0]!.bought).toMatchObject([{ quantity: 10 }]);
    expect(legs[0]!.holds).toEqual([]);
  });

  it('carries nothing to or from a start that is not a hub', () => {
    const lanes = { 'a>b': [row(1)] };
    const legs = planCarry(
      input(lanes, { path: [HOME, 'a', 'b', HOME], hubs: new Set(['a', 'b']) })
    );
    expect(legs[0]).toBeNull();
    expect(legs[1]!.bought).toMatchObject([{ sellAt: 'b' }]);
    expect(legs[2]).toBeNull();
  });

  it('can carry on to a hub start the loop ends at, but never sells where it bought', () => {
    const legs = planCarry(
      input({ 'b>a': [row(1, {}, 100)], 'b>c': [row(1, {}, 10)] }, { path: ['a', 'b', 'c', 'a'] })
    );
    expect(legs[1]!.bought).toMatchObject([{ typeId: 1, sellAt: 'a' }]);
    expect(legs[2]!.carriedIn).toMatchObject([{ typeId: 1 }]);
  });

  it('sends an item to its other hub once an earlier hub used up the demand at the better one', () => {
    const legs = planCarry(
      input(
        {
          'a>c': [row(5, { demandCapUnits: 30 }, 40, 30)],
          'b>c': [row(5, { demandCapUnits: 30 }, 40, 30)],
          'b>a': [row(5, {}, 30, 1000)],
        },
        { path: ['a', 'b', 'c', 'a'] }
      )
    );
    expect(legs[0]!.bought).toMatchObject([{ typeId: 5, sellAt: 'c', quantity: 30 }]);
    expect(legs[1]!.bought).toMatchObject([{ typeId: 5, sellAt: 'a' }]);
  });

  it('posts no more sell orders across the whole loop than the free order slots', () => {
    const legs = planCarry(
      input(
        { 'a>b': [row(1, {}, 50), row(2, {}, 40)], 'b>c': [row(3, {}, 30), row(4, {}, 20)] },
        { holds: null, orderSlots: 3 }
      )
    );
    expect(legs[0]!.bought.map((l) => l.typeId)).toEqual([1, 2]);
    expect(legs[1]!.bought.map((l) => l.typeId)).toEqual([3]);
    expect(legs[1]!.binding).toBe('slots');
  });

  it('needs no order slot for an item sold now to buy orders', () => {
    const ladder = [{ price: 150, units: 1000, orders: 1 }];
    const legs = planCarry(
      input(
        { 'a>b': [row(1, { destBuyLadder: ladder })], 'b>c': [row(2, { destBuyLadder: ladder })] },
        { holds: null, orderSlots: 0 }
      )
    );
    expect(legs.map((leg) => leg!.bought.length)).toEqual([1, 1]);
  });

  it('prefers a deep near market to a thin far one that pays a little more per unit', () => {
    const [leg] = planCarry(
      input(
        { 'a>b': [row(1, {}, 100, 10_000)], 'a>c': [row(1, { demandCapUnits: 5 }, 101, 5)] },
        { holds: null }
      )
    );
    expect(leg!.bought.map((l) => l.sellAt)).toEqual(['b']);
  });

  describe('Sell now top-up', () => {
    const instant = (typeId: number, profitPerUnit = 30) =>
      row(typeId, { destBuyLadder: [{ price: 140, units: 100_000, orders: 1 }] }, profitPerUnit);

    it('fills what the free order slots leave with Sell now items, which need no slot', () => {
      const [leg] = planCarry(
        input(
          { 'a>b': [row(1, { demandCapUnits: 200 }), row(2, { demandCapUnits: 200 })] },
          {
            path: ['a', 'b'],
            orderSlots: 1,
            topUp: (from, to) => (from === 'a' && to === 'b' ? [instant(2), instant(3)] : []),
          }
        )
      );
      expect(leg!.bought.map((l) => [l.typeId, postsOrder(l.candidate)])).toEqual([
        [1, true],
        [2, false],
      ]);
      expect(leg!.orders).toBe(1);
    });

    it('buys no Sell now item once the listed items fill the hold', () => {
      const [leg] = planCarry(
        input(
          { 'a>b': [row(1)] },
          {
            path: ['a', 'b'],
            holds: hold(500),
            topUp: () => [instant(3)],
          }
        )
      );
      expect(leg!.bought.map((l) => l.typeId)).toEqual([1]);
    });

    it('spends only what the listed items leave of the budget', () => {
      const [leg] = planCarry(
        input(
          { 'a>b': [row(1, { demandCapUnits: 100 })] },
          { path: ['a', 'b'], holds: null, budget: 15_000, topUp: () => [instant(3)] }
        )
      );
      expect(leg!.cost).toBeLessThanOrEqual(15_000 + 1e-6);
      expect(leg!.bought.map((l) => l.typeId)).toEqual([1, 3]);
    });
  });

  describe('pilot edits', () => {
    const edit = (
      leg: number,
      main: [number, LineOverride][],
      topUp: [number, LineOverride][] = []
    ): LegEdits[] => {
      const edits: LegEdits[] = [];
      edits[leg] = { main: new Map(main), topUp: new Map(topUp) };
      return edits;
    };
    const instant = (typeId: number) =>
      row(typeId, { destBuyLadder: [{ price: 140, units: 100_000, orders: 1 }] }, 30);
    const carryOn = {
      'a>c': [row(1, { demandCapUnits: 600 })],
      'b>c': [row(2, { demandCapUnits: 1000 })],
    };
    const ids = (lines: readonly { typeId: number; quantity: number }[]) =>
      lines.map((l) => [l.typeId, l.quantity]);

    it('keeps an unticked line as dropped and frees its hold space for the next leg', () => {
      expect(planCarry(input(carryOn)).map((leg) => ids(leg!.bought))).toEqual([
        [[1, 600]],
        [[2, 400]],
      ]);
      const [first, second] = planCarry(
        input(carryOn, { edits: edit(0, [[1, { selected: false }]]) })
      );
      expect(first!.bought).toEqual([]);
      expect(first!.unticked.map((l) => l.typeId)).toEqual([1]);
      expect(ids(second!.bought)).toEqual([[2, 1000]]);
    });

    it('carries a raised Bring on and shrinks the next leg', () => {
      const [first, second] = planCarry(
        input(carryOn, { edits: edit(0, [[1, { quantity: 900 }]]) })
      );
      expect(ids(first!.bought)).toEqual([[1, 900]]);
      expect(ids(second!.bought)).toEqual([[2, 100]]);
    });

    it('never buys an unticked sell order item as Sell now', () => {
      const [leg] = planCarry(
        input(
          { 'a>b': [row(1)] },
          {
            path: ['a', 'b'],
            topUp: () => [instant(1), instant(3)],
            edits: edit(0, [[1, { selected: false }]]),
          }
        )
      );
      expect(leg!.bought.map((l) => l.typeId)).toEqual([3]);
      expect(leg!.unticked.map((l) => l.typeId)).toEqual([1]);
    });

    it('applies a Sell now edit to the Sell now line only', () => {
      const [leg] = planCarry(
        input(
          { 'a>b': [row(1, { demandCapUnits: 200 })] },
          {
            path: ['a', 'b'],
            orderSlots: 1,
            topUp: () => [instant(1), instant(2)],
            edits: edit(
              0,
              [],
              [
                [1, { quantity: 5 }],
                [2, { quantity: 50 }],
              ]
            ),
          }
        )
      );
      expect(leg!.bought.map((l) => [l.typeId, postsOrder(l.candidate), l.quantity])).toEqual([
        [1, true, 200],
        [2, false, 50],
      ]);
    });

    it('keeps an edited line on its leg, and in the hold, when carried cargo fills it', () => {
      const lanes = { 'a>c': [row(1)], 'b>c': [row(2)] };
      const edits = edit(1, [[2, { quantity: 50 }]]);
      edits[0] = { main: new Map([[1, { quantity: 1000 }]]), topUp: new Map() };
      const [, second] = planCarry(input(lanes, { edits }));
      expect(ids(second!.bought)).toEqual([[2, 50]]);
      expect(second!.holds[0]!.usedM3).toBe(1050);
    });

    it('edits a Sell now loop, where every line sells now', () => {
      const [leg] = planCarry(
        input(
          { 'a>b': [instant(1), instant(2)] },
          { path: ['a', 'b'], edits: edit(0, [[1, { selected: false }]]) }
        )
      );
      expect(leg!.bought.map((l) => l.typeId)).toEqual([2]);
      expect(leg!.unticked.map((l) => l.typeId)).toEqual([1]);
    });

    it('keeps an edited line selling where it sold when it was edited', () => {
      const lanes = { 'a>b': [row(1, {}, 40)], 'a>c': [row(1, { expectedPrice: 300 }, 100)] };
      expect(planCarry(input(lanes))[0]!.bought.map((l) => l.sellAt)).toEqual(['c']);
      const [leg] = planCarry(
        input(lanes, { edits: edit(0, [[1, { quantity: 10, sellAt: 'b' }]]) })
      );
      expect(leg!.bought.map((l) => [l.sellAt, l.quantity])).toEqual([['b', 10]]);
    });

    it('keeps the legs before the first edit as they were shown', () => {
      const shown = planCarry(input(carryOn))[0]!;
      const kept = { ...shown, profit: 1 };
      const [first, second] = planCarry(
        input(carryOn, { kept: [kept], edits: edit(1, [[2, { quantity: 10 }]]) })
      );
      expect(first).toBe(kept);
      expect(ids(second!.bought)).toEqual([[2, 10]]);
      expect(second!.carriedIn.map((l) => l.typeId)).toEqual([1]);
    });

    it('records an edit on the pass and destination of the line it was made on', () => {
      const line = (typeId: number, topUp: boolean) =>
        ({ typeId, sellAt: 'c', topUp }) as CarryLine;
      const edited = editLines(undefined, [line(1, false), line(2, true)], { selected: false });
      expect([...edited.main]).toEqual([[1, { selected: false, sellAt: 'c' }]]);
      expect([...edited.topUp]).toEqual([[2, { selected: false, sellAt: 'c' }]]);
      expect(editLines(edited, [line(1, false)], null).main.size).toBe(0);
    });
  });
});
