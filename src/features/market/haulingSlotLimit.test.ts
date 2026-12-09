import { describe, expect, it } from 'vitest';
import { parseSlotCount, plannedSlots, slotLimitAfterEdit } from './haulingSlotLimit';

describe('plannedSlots', () => {
  const actual = { free: 120, total: 125 };

  it('plans for the free slots until the pilot sets a number', () => {
    expect(plannedSlots(actual, null, 7)).toEqual(actual);
  });

  it('plans for the number the pilot set, keeping the real total', () => {
    expect(plannedSlots(actual, { characterId: 7, slots: 200 }, 7)).toEqual({
      free: 200,
      total: 125,
    });
  });

  it('ignores a number set for another character', () => {
    expect(plannedSlots(actual, { characterId: 7, slots: 200 }, 8)).toEqual(actual);
  });

  it('has nothing to plan without a character', () => {
    expect(plannedSlots(null, { characterId: 7, slots: 200 }, 7)).toBeNull();
  });
});

describe('slotLimitAfterEdit', () => {
  it('forgets the setting when the pilot types the real free count back', () => {
    expect(slotLimitAfterEdit(120, 120, 7)).toBeNull();
  });

  it('keeps any other number for that character', () => {
    expect(slotLimitAfterEdit(150, 120, 7)).toEqual({ characterId: 7, slots: 150 });
  });
});

describe('parseSlotCount', () => {
  it('reads whole numbers, grouped or not, zero included', () => {
    expect(parseSlotCount('150')).toBe(150);
    expect(parseSlotCount('1,000')).toBe(1000);
    expect(parseSlotCount('0')).toBe(0);
  });

  it('refuses fractions, negatives, text and absurd counts', () => {
    for (const bad of ['1.5', '-2', 'abc', '', '1001', '1e9']) {
      expect(parseSlotCount(bad)).toBeNull();
    }
  });
});
