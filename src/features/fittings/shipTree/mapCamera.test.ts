import { describe, expect, it } from 'vitest';
import {
  FIT_FLOOR,
  MAX_ZOOM,
  MIN_ZOOM,
  fitCamera,
  focusCamera,
  initialCamera,
  wheelZoomFactor,
  zoomAround,
} from './mapCamera';

describe('fitCamera', () => {
  it('centres the tree at 100% when it fits', () => {
    expect(fitCamera({ width: 400, height: 200 }, { width: 1000, height: 600 })).toEqual({
      z: 1,
      x: 300,
      y: 200,
    });
  });
  it('shrinks to fit, never below the floor', () => {
    expect(fitCamera({ width: 1920, height: 200 }, { width: 1000, height: 600 }).z).toBe(0.5);
    expect(fitCamera({ width: 100_000, height: 200 }, { width: 1000, height: 600 }).z).toBe(
      FIT_FLOOR
    );
  });
});

describe('initialCamera', () => {
  it('centres the tree at 100%, unlike fitCamera never shrinking it to fit', () => {
    expect(initialCamera({ width: 1920, height: 200 }, { width: 1000, height: 600 })).toEqual({
      z: 1,
      x: -460,
      y: 200,
    });
  });
  it('centres a smaller tree with room to spare, same as fitCamera would', () => {
    expect(initialCamera({ width: 400, height: 200 }, { width: 1000, height: 600 })).toEqual(
      fitCamera({ width: 400, height: 200 }, { width: 1000, height: 600 })
    );
  });
  it('respects a left inset the same way fitCamera does', () => {
    const plain = initialCamera({ width: 400, height: 200 }, { width: 1000, height: 800 });
    const cam = initialCamera({ width: 400, height: 200 }, { width: 1256, height: 800 }, 256);
    expect(cam).toEqual({ ...plain, x: plain.x + 256 });
  });
});

describe('focusCamera', () => {
  it('centres the class and zooms in to at least 80%', () => {
    const node = {
      def: { id: 8, parent: null, lane: 'main' as const },
      x: 100,
      y: 100,
      cols: 1,
      w: 100,
      h: 100,
    };
    expect(focusCamera(node, { width: 1000, height: 600 }, 0.5)).toEqual({
      z: 0.8,
      x: 380,
      y: 180,
    });
  });
});

describe('focusCamera with a covered right edge', () => {
  it('centres the class in the part the slide-out leaves visible', () => {
    const node = {
      def: { id: 8, parent: null, lane: 'main' as const },
      x: 100,
      y: 100,
      cols: 1,
      w: 100,
      h: 100,
    };
    expect(focusCamera(node, { width: 1000, height: 600 }, 0.5, 1, 400)).toEqual({
      z: 0.8,
      x: 180,
      y: 180,
    });
  });
});

describe('zoomAround', () => {
  it('keeps the point under the pointer still', () => {
    const cam = zoomAround({ x: 0, y: 0, z: 1 }, 2, 100, 50);
    expect(cam).toEqual({ z: 2, x: -100, y: -50 });
    expect(zoomAround({ x: 0, y: 0, z: 2 }, 10, 0, 0).z).toBe(MAX_ZOOM);
  });

  it('clamps to the bounds it is given instead of the Ship Tree range', () => {
    const bounds = { min: 0.01, max: 8 };
    expect(zoomAround({ x: 0, y: 0, z: 0.05 }, 0.1, 0, 0, 1, bounds).z).toBe(0.01);
    expect(zoomAround({ x: 0, y: 0, z: 4 }, 10, 0, 0, 1, bounds).z).toBe(8);
    expect(zoomAround({ x: 0, y: 0, z: 0.05 }, 2, 0, 0, 1, bounds).z).toBe(0.1);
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

describe('fitCamera with a left inset', () => {
  it('fits the tree into the area right of an overlay panel', () => {
    const plain = fitCamera({ width: 1000, height: 500 }, { width: 1000, height: 800 });
    const cam = fitCamera({ width: 1000, height: 500 }, { width: 1256, height: 800 }, 256);
    expect(cam).toEqual({ ...plain, x: plain.x + 256 });
  });
});

describe.each([0.875, 1, 1.125, 1.25])('camera at text scale %s', (scale) => {
  const viewport = { width: 1000, height: 600 };
  const node = {
    def: { id: 8, parent: null, lane: 'main' as const },
    x: 100,
    y: 100,
    cols: 1,
    w: 100,
    h: 100,
  };

  it('opens at 100% times the scale, centred', () => {
    const world = { width: 400, height: 200 };
    expect(initialCamera(world, viewport, 0, scale)).toEqual({
      z: scale,
      x: (1000 - 400 * scale) / 2,
      y: (600 - 200 * scale) / 2,
    });
  });

  it('fit never exceeds, or drops below, the scaled bounds', () => {
    expect(fitCamera({ width: 100, height: 100 }, viewport, 0, scale).z).toBe(scale);
    expect(fitCamera({ width: 100_000, height: 200 }, viewport, 0, scale).z).toBe(
      FIT_FLOOR * scale
    );
  });

  it('focus zooms in to at least 80% times the scale', () => {
    expect(focusCamera(node, viewport, 0.1, scale)).toEqual({
      z: 0.8 * scale,
      x: 500 - 150 * 0.8 * scale,
      y: 300 - 150 * 0.8 * scale,
    });
  });

  it('zoom clamps to the scaled bounds', () => {
    expect(zoomAround({ x: 0, y: 0, z: scale }, 100, 0, 0, scale).z).toBe(MAX_ZOOM * scale);
    expect(zoomAround({ x: 0, y: 0, z: scale }, 0.001, 0, 0, scale).z).toBe(MIN_ZOOM * scale);
  });
});
