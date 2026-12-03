import { describe, expect, it } from 'vitest';
import type { DemandAggregate } from '@/engine/market/haulingMarket';
import type { HaulingDemand } from './haulingDemand';
import { unsteadyDemand } from './unsteadyDemand';

function aggregate(daysWithTrades: number, orderSum: number): DemandAggregate {
  return {
    volume: 3000,
    daysWithTrades,
    orderSum,
    recentSalePrice: 100,
    latestDay: { date: '2026-12-01', highest: 100, lowest: 90 },
  };
}

function demand(entries: [number, DemandAggregate][]): HaulingDemand {
  return { asOf: '2026-12-01', lastSyncedAt: 1, days: 30, types: new Map(entries) };
}

describe('unsteadyDemand', () => {
  it('flags a product traded on only some days as selling in bursts', () => {
    expect(unsteadyDemand(demand([[34, aggregate(10, 40)]]), 34)).toEqual({
      demand: 'bursts',
      daysWithTrades: 10,
    });
  });

  it('flags a product with few days or thin orders as rarely selling', () => {
    expect(unsteadyDemand(demand([[34, aggregate(3, 12)]]), 34)?.demand).toBe('rarely');
    expect(unsteadyDemand(demand([[34, aggregate(25, 25)]]), 34)?.demand).toBe('rarely');
  });

  it('says nothing for a product trading most days', () => {
    expect(unsteadyDemand(demand([[34, aggregate(28, 200)]]), 34)).toBeNull();
  });

  it('says nothing when demand data is missing or lacks the product', () => {
    expect(unsteadyDemand(null, 34)).toBeNull();
    expect(unsteadyDemand(demand([]), 34)).toBeNull();
  });
});
