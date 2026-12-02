import { describe, expect, it } from 'vitest';
import { boundsCamera, centreOn, easeInOut, flyFrame, starMapZoomBounds } from './camera';

const view = { width: 1000, height: 500 };

describe('boundsCamera', () => {
  const none = { top: 0, right: 0, bottom: 0, left: 0 };
  it('fits the points and centres them', () => {
    expect(
      boundsCamera(
        [
          { x: 0, y: 0 },
          { x: 100, y: 50 },
        ],
        view,
        none
      )
    ).toEqual({ z: 10, x: 0, y: 0 });
  });

  it('keeps the points inside screen-pixel insets at any zoom', () => {
    const inset = { top: 60, right: 80, bottom: 40, left: 20 };
    const pts = [
      { x: 0, y: 0 },
      { x: 100, y: 50 },
    ];
    const cam = boundsCamera(pts, view, inset);
    expect(cam.z).toBe(8);
    expect(0 * cam.z + cam.x).toBeGreaterThanOrEqual(inset.left);
    expect(100 * cam.z + cam.x).toBeLessThanOrEqual(view.width - inset.right);
    expect(0 * cam.z + cam.y).toBe(inset.top);
    expect(50 * cam.z + cam.y).toBe(view.height - inset.bottom);
  });

  it('caps the zoom when the points sit on one line', () => {
    const cam = boundsCamera(
      [
        { x: 0, y: 10 },
        { x: 100, y: 10 },
      ],
      view,
      none,
      3
    );
    expect(cam.z).toBe(3);
    expect(10 * cam.z + cam.y).toBe(view.height / 2);
  });
});

describe('centreOn', () => {
  it('puts a point mid-screen, or mid of the top half when a drawer covers the rest', () => {
    expect(centreOn({ x: 10, y: 10 }, view, 2)).toEqual({ z: 2, x: 480, y: 230 });
    expect(centreOn({ x: 10, y: 10 }, view, 2, 250)).toEqual({ z: 2, x: 480, y: 105 });
  });

  it('centres in the part a side panel leaves uncovered', () => {
    expect(centreOn({ x: 10, y: 10 }, view, 2, 0, 400)).toEqual({ z: 2, x: 280, y: 230 });
  });
});

describe('starMapZoomBounds', () => {
  it('runs from the whole world with room around it to a few systems across', () => {
    const { min, max } = starMapZoomBounds(10_000, view);
    expect(min).toBeCloseTo(500 / 10_800);
    expect(max).toBeCloseTo(1000 / 120);
    expect(max / min).toBeGreaterThan(60);
  });
});

describe('flyFrame', () => {
  const from = { z: 1, x: 0, y: 0 };
  const to = { z: 4, x: -1000, y: -500 };
  it('starts at the start and lands on the target', () => {
    expect(flyFrame(from, to, view, 0)).toEqual(from);
    const end = flyFrame(from, to, view, 1);
    expect(end.z).toBeCloseTo(4);
    expect(end.x).toBeCloseTo(-1000);
    expect(end.y).toBeCloseTo(-500);
  });
  it('zooms geometrically, so halfway is the geometric mean', () => {
    expect(flyFrame(from, to, view, 0.5).z).toBeCloseTo(2);
  });
});

describe('easeInOut', () => {
  it('is symmetric and pinned at the ends', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBe(0.5);
    expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1);
  });
});
