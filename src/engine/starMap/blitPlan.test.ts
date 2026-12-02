import { describe, expect, it } from 'vitest';
import { blitPlan, CACHE_MARGIN_PX } from './blitPlan';

const camera = { x: 0, y: 0, z: 1 };
const key = ['model', 'layer', 7];
const cached = { camera, key };

describe('blitPlan', () => {
  it('reuses the bitmap for a pan inside the margin, rebuilds past it', () => {
    expect(blitPlan(cached, { x: CACHE_MARGIN_PX, y: -150, z: 1 }, key, false)).toBe('pan');
    expect(blitPlan(cached, { x: CACHE_MARGIN_PX + 1, y: 0, z: 1 }, key, false)).toBe('rebuild');
  });

  it('rebuilds when a key part such as the selected system changes, or with nothing cached', () => {
    expect(blitPlan(cached, camera, ['model', 'layer', 8], false)).toBe('rebuild');
    expect(blitPlan(null, camera, key, false)).toBe('rebuild');
  });

  it('scales the bitmap while zooming under way, up to 3x, and rebuilds once it stops', () => {
    expect(blitPlan(cached, { x: 0, y: 0, z: 2 }, key, true)).toBe('scaled');
    expect(blitPlan(cached, { x: 0, y: 0, z: 1 / 3 }, key, true)).toBe('scaled');
    expect(blitPlan(cached, { x: 0, y: 0, z: 3.5 }, key, true)).toBe('rebuild');
    expect(blitPlan(cached, { x: 0, y: 0, z: 2 }, key, false)).toBe('rebuild');
  });
});
