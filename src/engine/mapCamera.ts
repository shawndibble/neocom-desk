import { clamp } from './math';

export interface Camera {
  x: number;
  y: number;
  z: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface ZoomBounds {
  min: number;
  max: number;
}

export function zoomAround(
  cam: Camera,
  factor: number,
  px: number,
  py: number,
  bounds: ZoomBounds
): Camera {
  const z = clamp(cam.z * factor, bounds.min, bounds.max);
  return { z, x: px - ((px - cam.x) * z) / cam.z, y: py - ((py - cam.y) * z) / cam.z };
}

const WHEEL_SENSITIVITY = 0.002;

export function wheelZoomFactor(deltaY: number): number {
  return Math.exp(-deltaY * WHEEL_SENSITIVITY);
}
