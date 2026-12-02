import { toScreen, type Camera } from './camera';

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
    const p = toScreen(cam, s);
    const d = (p.x - px) ** 2 + (p.y - py) ** 2;
    if (d < bestD) {
      bestD = d;
      best = s.id;
    }
  }
  return best;
}
