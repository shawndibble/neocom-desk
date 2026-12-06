import { describe, expect, it } from 'vitest';
import { DEFAULT_MIN_LIST_GAIN, parseMinListGain } from './sellPlanSettings';

describe('parseMinListGain', () => {
  it('keeps a stored unit and non-negative value', () => {
    expect(parseMinListGain({ unit: 'pct', value: 10 })).toEqual({ unit: 'pct', value: 10 });
    expect(parseMinListGain({ unit: 'isk', value: 0 })).toEqual({ unit: 'isk', value: 0 });
  });

  it('rejects anything else', () => {
    expect(parseMinListGain({ unit: 'eur', value: 1 })).toBeNull();
    expect(parseMinListGain({ unit: 'isk', value: -1 })).toBeNull();
    expect(parseMinListGain({ unit: 'isk', value: Number.NaN })).toBeNull();
    expect(parseMinListGain('1000')).toBeNull();
  });

  it('defaults to no minimum, so the plan matches the copy menu until set', () => {
    expect(DEFAULT_MIN_LIST_GAIN).toEqual({ unit: 'isk', value: 0 });
  });
});
