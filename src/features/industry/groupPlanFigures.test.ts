import { describe, it, expect } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import { cheaperWay, groupStrategy } from './groupPlanFigures';

describe('cheaperWay', () => {
  it('names the cheaper way only when the figures can settle it', () => {
    expect(cheaperWay({ buildCost: 10, buildIsFloor: false, buyCost: 12 })).toBe('build');
    expect(cheaperWay({ buildCost: 10, buildIsFloor: false, buyCost: 8 })).toBe('buy');
    expect(cheaperWay({ buildCost: 10, buildIsFloor: true, buyCost: 12 })).toBeNull();
    expect(cheaperWay({ buildCost: 10, buildIsFloor: true, buyCost: 8 })).toBe('buy');
    expect(cheaperWay({ buildCost: 10, buildIsFloor: false, buyCost: null })).toBeNull();
  });
});

describe('groupStrategy', () => {
  const plan = (extra: Partial<BuildPlanRecord>) => extra as BuildPlanRecord;

  it('reads the one strategy every plan follows, else custom', () => {
    expect(groupStrategy({}, [plan({}), plan({})])).toBe('cost-effective');
    expect(
      groupStrategy({}, [plan({ buildStrategy: 'buy' }), plan({ buildStrategy: 'buy' })])
    ).toBe('buy');
    expect(groupStrategy({}, [plan({ buildHere: [1] }), plan({})])).toBe('custom');
    expect(groupStrategy({}, [plan({ buildStrategy: 'buy' }), plan({})])).toBe('custom');
  });
});
