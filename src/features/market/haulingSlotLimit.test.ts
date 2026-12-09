import { describe, expect, it } from 'vitest';
import { plannedSlots, slotLimitAfterEdit } from './haulingSlotLimit';

describe('plannedSlots', () => {
  const actual = { free: 120, total: 125 };

  it('plans for the free slots until the pilot sets a number', () => {
    expect(plannedSlots(actual, null)).toEqual(actual);
  });

  it('plans for the number the pilot set, keeping the real total', () => {
    expect(plannedSlots(actual, 200)).toEqual({ free: 200, total: 125 });
  });

  it('has nothing to plan without a character', () => {
    expect(plannedSlots(null, 200)).toBeNull();
  });
});

describe('slotLimitAfterEdit', () => {
  it('forgets the setting when the pilot types the real free count back', () => {
    expect(slotLimitAfterEdit(120, 120)).toBeNull();
  });

  it('keeps any other number', () => {
    expect(slotLimitAfterEdit(150, 120)).toBe(150);
  });
});
