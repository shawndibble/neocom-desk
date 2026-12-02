import type { Camera } from './camera';

export const CACHE_MARGIN_PX = 200;
const MAX_SCALED_BLIT = 3;

export type BlitPlan = 'pan' | 'scaled' | 'rebuild';

export function blitPlan(
  cached: { camera: Camera; key: readonly unknown[] } | null,
  cam: Camera,
  key: readonly unknown[],
  interacting: boolean
): BlitPlan {
  if (!cached || !key.every((k, i) => k === cached.key[i])) return 'rebuild';
  const ratio = cam.z / cached.camera.z;
  const near =
    Math.abs(cam.x - cached.camera.x) <= CACHE_MARGIN_PX &&
    Math.abs(cam.y - cached.camera.y) <= CACHE_MARGIN_PX;
  if (ratio === 1 && near) return 'pan';
  if (interacting && ratio <= MAX_SCALED_BLIT && ratio >= 1 / MAX_SCALED_BLIT) return 'scaled';
  return 'rebuild';
}
