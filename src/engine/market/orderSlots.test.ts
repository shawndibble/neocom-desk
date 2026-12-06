import { describe, it, expect } from 'vitest';
import type { TrainedSkill } from '@/engine/types';
import {
  freeOrderSlots,
  BASE_ORDER_SLOTS,
  ORDER_SLOT_SKILLS,
  maxMarketOrders,
  orderSlotBreakdown,
  orderSlotTone,
} from './orderSlots';

function trained(levels: Record<number, number>): Map<number, TrainedSkill> {
  return new Map(
    Object.entries(levels).map(([typeID, level]) => [Number(typeID), { level, sp: 0 }])
  );
}

const [TRADE, RETAIL, WHOLESALE, TYCOON] = ORDER_SLOT_SKILLS.map((s) => s.typeID);

describe('maxMarketOrders', () => {
  it('gives the untrained base with no trade skills at all', () => {
    expect(maxMarketOrders(new Map())).toBe(BASE_ORDER_SLOTS);
    expect(BASE_ORDER_SLOTS).toBe(5);
  });

  it('adds 4 slots per level of Trade', () => {
    expect(maxMarketOrders(trained({ [TRADE]: 1 }))).toBe(5 + 4);
    expect(maxMarketOrders(trained({ [TRADE]: 5 }))).toBe(5 + 20);
  });

  it('adds 8 per Retail, 16 per Wholesale, 32 per Tycoon level', () => {
    expect(maxMarketOrders(trained({ [RETAIL]: 3 }))).toBe(5 + 24);
    expect(maxMarketOrders(trained({ [WHOLESALE]: 2 }))).toBe(5 + 32);
    expect(maxMarketOrders(trained({ [TYCOON]: 4 }))).toBe(5 + 128);
  });

  it('sums every trade skill the character has', () => {
    expect(maxMarketOrders(trained({ [TRADE]: 5, [RETAIL]: 4, [WHOLESALE]: 1 }))).toBe(
      5 + 20 + 32 + 16
    );
  });

  it('caps at 305 with all four skills at V', () => {
    const all = trained({ [TRADE]: 5, [RETAIL]: 5, [WHOLESALE]: 5, [TYCOON]: 5 });
    expect(maxMarketOrders(all)).toBe(305);
  });

  it('ignores skills that are not trade skills', () => {
    expect(maxMarketOrders(trained({ 3300: 5 }))).toBe(BASE_ORDER_SLOTS);
  });

  it('clamps a level outside 0-5 rather than trusting it', () => {
    expect(maxMarketOrders(trained({ [TRADE]: 9 }))).toBe(5 + 20);
    expect(maxMarketOrders(trained({ [TRADE]: -2 }))).toBe(BASE_ORDER_SLOTS);
  });
});

describe('orderSlotBreakdown', () => {
  it("lists base plus each skill's contribution, summing to the ceiling", () => {
    const map = trained({ [TRADE]: 5, [RETAIL]: 3, [TYCOON]: 6 });
    const b = orderSlotBreakdown(map);
    expect(b.base).toBe(BASE_ORDER_SLOTS);
    expect(b.skills).toEqual([
      { typeID: TRADE, level: 5, slots: 20 },
      { typeID: RETAIL, level: 3, slots: 24 },
      { typeID: ORDER_SLOT_SKILLS[2].typeID, level: 0, slots: 0 },
      { typeID: TYCOON, level: 5, slots: 160 },
    ]);
    expect(b.total).toBe(maxMarketOrders(map));
    expect(b.total).toBe(5 + 20 + 24 + 160);
  });
});

describe('orderSlotTone', () => {
  it('is default below 95% of the ceiling', () => {
    expect(orderSlotTone(144, 305)).toBe('default');
  });
  it('turns warning at 95%', () => {
    expect(orderSlotTone(290, 305)).toBe('warning');
    expect(orderSlotTone(289, 305)).toBe('default');
  });
  it('turns danger at the cap and beyond', () => {
    expect(orderSlotTone(305, 305)).toBe('danger');
    expect(orderSlotTone(310, 305)).toBe('danger');
  });
  it('reads a zero ceiling as full rather than dividing by it', () => {
    expect(orderSlotTone(0, 0)).toBe('danger');
  });
});

describe('freeOrderSlots', () => {
  it('is the order limit minus open orders, never below zero', () => {
    expect(freeOrderSlots(65, 55)).toBe(10);
    expect(freeOrderSlots(5, 9)).toBe(0);
  });
});
