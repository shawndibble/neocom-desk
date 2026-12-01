import type { Camera } from './camera';

export const HIT_RADIUS_PX = 14;

export function nearestSystem(
  systems: readonly { id: number; x: number; y: number }[],
  cam: Camera,
  px: number,
  py: number,
  radiusPx = HIT_RADIUS_PX
): number | null {
  let best: number | null = null;
  let bestD = radiusPx * radiusPx;
  for (const s of systems) {
    const dx = s.x * cam.z + cam.x - px;
    const dy = s.y * cam.z + cam.y - py;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = s.id;
    }
  }
  return best;
}
