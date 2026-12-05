import { describe, expect, it } from 'vitest';
import { deltaTone } from './implantFinderFormat';

describe('deltaTone', () => {
  it('is good when a more-is-better figure rises and bad when it falls', () => {
    expect(deltaTone('more', 160142, 164000)).toBe('good');
    expect(deltaTone('more', 160142, 154042)).toBe('bad');
  });

  it('flips for a less-is-better figure', () => {
    expect(deltaTone('less', 10, 9)).toBe('good');
    expect(deltaTone('less', 10, 11)).toBe('bad');
  });

  it('is neutral when the change rounds to 0.0%', () => {
    expect(deltaTone('more', 160142, 160142)).toBe('neutral');
    expect(deltaTone('more', 100000, 100003)).toBe('neutral');
  });

  it('reads a move off a zero baseline by its direction', () => {
    expect(deltaTone('more', 0, 5)).toBe('good');
    expect(deltaTone('less', 0, 5)).toBe('bad');
    expect(deltaTone('more', 0, 0)).toBe('neutral');
  });
});
