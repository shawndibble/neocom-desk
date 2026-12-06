import { describe, expect, it } from 'vitest';
import { HOME, planLoop, type LoopInput } from './haulingLoop';

const JUMPS: Record<string, number> = {
  'home>a': 1,
  'home>b': 10,
  'home>c': 10,
  'a>b': 5,
  'b>c': 5,
  'a>c': 20,
};

function jumps(from: string, to: string): number | null {
  return JUMPS[`${from}>${to}`] ?? JUMPS[`${to}>${from}`] ?? null;
}

type TestLeg = { profit: number; cost: number; orders?: number };

function input(over: Partial<LoopInput<TestLeg>> = {}): LoopInput<TestLeg> {
  return {
    hubs: ['a', 'b', 'c'],
    start: HOME,
    budget: null,
    jumps,
    planLeg: (from: string, to: string) => ({ profit: from < to ? 10 : 1, cost: 100 }),
    ...over,
  };
}

describe('planLoop', () => {
  it('plans nothing for fewer than two hubs', () => {
    expect(planLoop(input({ hubs: ['a'] }))).toBeNull();
    expect(planLoop(input({ hubs: [] }))).toBeNull();
  });

  it('tries every order and ranks by ISK per jump', () => {
    const loop = planLoop(input())!;
    expect(loop.legs.map((l) => `${l.from}>${l.to}`)).toEqual(['home>a', 'a>b', 'b>c', 'c>home']);
    expect(loop.jumps).toBe(21);
    expect(loop.profit).toBe(20);
    expect(loop.iskPerJump).toBeCloseTo(20 / 21);
  });

  it('carries no cargo on a leg to or from a start that is not a hub, but counts its jumps', () => {
    const loop = planLoop(input())!;
    expect(loop.legs[0]).toMatchObject({ from: HOME, to: 'a', jumps: 1, plan: null });
    expect(loop.legs[3]).toMatchObject({ from: 'c', to: HOME, jumps: 10, plan: null });
  });

  it('starts and ends at a chosen hub without an empty first leg', () => {
    const loop = planLoop(input({ start: 'b' }))!;
    expect(loop.legs.map((l) => `${l.from}>${l.to}`)).toEqual(['b>a', 'a>b']);
    expect(loop.legs.every((l) => l.plan !== null)).toBe(true);
  });

  it('skips a picked hub when the loop earns more per jump without it', () => {
    const loop = planLoop(
      input({
        planLeg: (from: string, to: string) => ({
          profit: from === 'c' || to === 'c' ? 0 : 10,
          cost: 0,
        }),
      })
    )!;
    expect(loop.legs.map((l) => `${l.from}>${l.to}`)).toEqual(['home>a', 'a>b', 'b>home']);
    expect(loop.profit).toBe(10);
    expect(loop.skipped).toEqual([{ hub: 'c', reason: 'earnsLess' }]);
  });

  describe('the loop through every picked hub', () => {
    const cEarnsNothing = (from: string, to: string) => ({
      profit: from === 'c' || to === 'c' ? 0 : 10,
      cost: 0,
    });

    it('is given beside a best loop that skips a hub', () => {
      const loop = planLoop(input({ planLeg: cEarnsNothing }))!;
      expect(loop.alternative).toEqual({ profit: 10, jumps: 21, iskPerJump: 10 / 21 });
    });

    it('is planned when asked, with the best loop given beside it', () => {
      const loop = planLoop(input({ planLeg: cEarnsNothing, visitAll: true }))!;
      expect(loop.legs).toHaveLength(4);
      expect(loop.skipped).toEqual([]);
      expect(loop.alternative).toEqual({ profit: 10, jumps: 16, iskPerJump: 10 / 16 });
    });

    it('says a hub no loop through every reachable hub can route is skipped for want of a route', () => {
      const loop = planLoop(
        input({
          hubs: ['a', 'b', 'c', 'x'],
          start: 'a',
          visitAll: true,
          jumps: (from, to) =>
            [from, to].includes('x') && [from, to].some((h) => h !== 'a' && h !== 'x') ? null : 1,
        })
      )!;
      expect(loop.skipped).toEqual([{ hub: 'x', reason: 'noRoute' }]);
    });

    it('is not given when the best loop already visits every hub', () => {
      expect(planLoop(input())!.alternative).toBeUndefined();
      expect(planLoop(input({ visitAll: true }))!.alternative).toBeUndefined();
    });
  });

  it('says a hub was skipped for want of a route when every loop through it has unknown jumps', () => {
    const loop = planLoop(
      input({
        jumps: (from, to) => (from === 'c' || to === 'c' ? null : jumps(from, to)),
      })
    )!;
    expect(loop.skipped).toEqual([{ hub: 'c', reason: 'noRoute' }]);
  });

  it('keeps two hubs when the start is not a hub', () => {
    const loop = planLoop(input({ planLeg: () => ({ profit: 0, cost: 0 }) }))!;
    const stops = new Set(loop.legs.flatMap((l) => [l.from, l.to]));
    stops.delete(HOME);
    expect(stops.size).toBeGreaterThanOrEqual(2);
  });

  it('prices carry-on on loops of three hubs or more, not on two-hub loops it cannot help', () => {
    const refined: string[] = [];
    const loop = planLoop(
      input({
        start: 'a',
        jumps: () => 1,
        planLeg: (from: string, to: string) => ({
          profit: (from === 'a' && to === 'b') || (from === 'b' && to === 'a') ? 10 : 0,
          cost: 0,
        }),
        refine: (path) => {
          refined.push(path.join('>'));
          return path.slice(1).map(() => ({ profit: 100, cost: 0 }));
        },
      })
    )!;
    expect(refined.every((path) => new Set(path.split('>')).size >= 3)).toBe(true);
    expect(loop.legs).toHaveLength(3);
  });

  it('plans a leg once for each budget it is planned under', () => {
    const calls: string[] = [];
    planLoop(
      input({
        budget: 50,
        planLeg: (from, to, left) => {
          calls.push(`${from}>${to}>${left}`);
          return { profit: 10, cost: 100 };
        },
      })
    );
    expect(new Set(calls).size).toBe(calls.length);
  });

  it('ranks an order with unknown jumps below every order with known jumps', () => {
    const loop = planLoop(
      input({
        jumps: (from, to) => (from === 'home' && to === 'a' ? null : jumps(from, to)),
      })
    )!;
    expect(loop.legs[0]!.to).not.toBe('a');
    expect(loop.iskPerJump).not.toBeNull();
  });

  it('gives no ISK per jump when every order has an unknown leg', () => {
    const loop = planLoop(input({ jumps: () => null }))!;
    expect(loop.jumps).toBeNull();
    expect(loop.iskPerJump).toBeNull();
    expect(loop.profit).toBe(20);
  });

  it('shares one budget across the loop: each leg gets what earlier legs left', () => {
    const budgets: number[] = [];
    const loop = planLoop(
      input({
        hubs: ['a', 'b'],
        start: 'a',
        budget: 250,
        planLeg: (_from, _to, left) => {
          if (left !== null) budgets.push(left);
          const cost = Math.min(200, left ?? 200);
          return { profit: cost / 10, cost };
        },
      })
    )!;
    expect(budgets).toEqual([50]);
    expect(loop.legs.map((l) => l.plan?.cost)).toEqual([200, 50]);
  });

  it('shares the free order slots across the loop like the budget', () => {
    const slots: (number | null)[] = [];
    const loop = planLoop(
      input({
        hubs: ['a', 'b'],
        start: 'a',
        orderSlots: 5,
        planLeg: (_from, _to, _left, slotsLeft) => {
          slots.push(slotsLeft);
          const orders = Math.min(4, slotsLeft ?? 4);
          return { profit: orders, cost: 0, orders };
        },
      })
    )!;
    expect(slots).toEqual([null, null, 1]);
    expect(loop.legs.map((l) => l.plan?.orders)).toEqual([4, 1]);
  });

  it('re-plans only the top three orders, and the top three through every hub, with carry-on', () => {
    const refined: string[] = [];
    const loop = planLoop(
      input({
        hubs: ['a', 'b', 'c', 'd'],
        jumps: () => 1,
        refine: (path) => {
          refined.push(path.join('>'));
          const better = refined.length === 3;
          return path
            .slice(1)
            .map((to, i) =>
              path[i] === HOME || to === HOME ? null : { profit: better ? 100 : 0, cost: 0 }
            );
        },
      })
    )!;
    expect(refined).toHaveLength(new Set(refined).size);
    expect(refined.length).toBeLessThanOrEqual(6);
    expect(loop.legs.map((l) => l.from).join('>')).toBe(
      refined[2]!.split('>').slice(0, -1).join('>')
    );
    const hubLegs = refined[2]!.split('>').filter((stop) => stop !== HOME).length - 1;
    expect(loop.profit).toBe(100 * hubLegs);
  });

  it('keeps the plan without carry-on when carry-on earns less', () => {
    const loop = planLoop(
      input({
        refine: (path) => path.slice(1).map(() => ({ profit: 0, cost: 0 })),
      })
    )!;
    expect(loop.profit).toBe(20);
  });
});
