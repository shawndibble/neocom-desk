import { describe, expect, it } from 'vitest';
import { Camera } from './camera';

const distance = (camera: Camera) => Math.hypot(...camera.eye.position);

describe('Camera', () => {
  it('rests at a distance set by the reach of the hull', () => {
    expect(distance(new Camera(2, false)) / distance(new Camera(1, false))).toBeCloseTo(2, 6);
  });

  it('glides out to a wider reach, keeping the zoom the viewer chose', () => {
    const camera = new Camera(1, false);
    camera.zoom(0.8);
    camera.move(1e7);
    const before = distance(camera);
    camera.refit(1.1);
    expect(distance(camera)).toBeCloseTo(before, 6);
    expect(camera.move(16)).toBe(true);
    camera.move(1e7);
    expect(distance(camera) / before).toBeCloseTo(1.1, 4);
  });

  it('does not move for the reach it already has', () => {
    const camera = new Camera(1, false);
    camera.refit(1);
    expect(camera.move(16)).toBe(false);
  });
});
