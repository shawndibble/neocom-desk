import { describe, expect, it } from 'vitest';
import { costIndexEligibility } from './costIndexEligibility';

describe('costIndexEligibility', () => {
  it('lets manufacturing run only where an NPC industry station is', () => {
    const eligible = costIndexEligibility('manufacturing', new Set([1]));
    expect(eligible(1, 0.9)).toBe(true);
    expect(eligible(2, 0.9)).toBe(false);
  });

  it('treats every system as able to manufacture when the station list is unknown', () => {
    expect(costIndexEligibility('manufacturing', null)(2, 0.9)).toBe(true);
  });

  it('lets reactions run anywhere but highsec, whatever the station list says', () => {
    const eligible = costIndexEligibility('reaction', new Set());
    expect(eligible(1, 0.5)).toBe(false);
    expect(eligible(1, 0.4)).toBe(true);
    expect(eligible(1, -0.3)).toBe(true);
    expect(eligible(1, undefined)).toBe(true);
  });
});
