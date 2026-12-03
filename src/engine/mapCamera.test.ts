import { describe, expect, it } from 'vitest';
import { wheelZoomFactor, zoomAround } from './mapCamera';

describe('zoomAround', () => {
  const bounds = { min: 0.01, max: 8 };

  it('keeps the point under the pointer still', () => {
    expect(zoomAround({ x: 0, y: 0, z: 1 }, 2, 100, 50, bounds)).toEqual({ z: 2, x: -100, y: -50 });
  });

  it('clamps to the bounds it is given', () => {
    expect(zoomAround({ x: 0, y: 0, z: 0.05 }, 0.1, 0, 0, bounds).z).toBe(0.01);
    expect(zoomAround({ x: 0, y: 0, z: 4 }, 10, 0, 0, bounds).z).toBe(8);
    expect(zoomAround({ x: 0, y: 0, z: 0.05 }, 2, 0, 0, bounds).z).toBe(0.1);
  });
});

describe('wheelZoomFactor', () => {
  it('zooms in on a negative delta (scroll up) and out on a positive one', () => {
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100)).toBeLessThan(1);
  });
  it('is a no-op with no vertical delta', () => {
    expect(wheelZoomFactor(0)).toBe(1);
  });
  it('zooming in then out by the same delta round-trips to 1', () => {
    expect(wheelZoomFactor(-50) * wheelZoomFactor(50)).toBeCloseTo(1, 10);
  });
});
