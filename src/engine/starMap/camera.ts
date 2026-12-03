import type { Camera, Size, ZoomBounds } from '../mapCamera';

export type { Camera, Size };

interface Point {
  x: number;
  y: number;
}

const WORLD_PADDING = 400;
const MAX_ZOOM_SPAN_PX = 120;
const FOCUS_SPAN = 520;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const FIT_INSET: Insets = { top: 56, right: 96, bottom: 24, left: 28 };
export const WORLD_INSET: Insets = { top: 16, right: 16, bottom: 16, left: 16 };

export const toScreen = (cam: Camera, p: Point): Point => ({
  x: p.x * cam.z + cam.x,
  y: p.y * cam.z + cam.y,
});

export const focusZoom = (view: Size): number => Math.min(view.width, view.height) / FOCUS_SPAN;

export function boundsCamera(
  points: readonly Point[],
  view: Size,
  inset: Insets,
  maxZ = Infinity
): Camera {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const w = Math.max(1, view.width - inset.left - inset.right);
  const h = Math.max(1, view.height - inset.top - inset.bottom);
  const z = Math.min(maxZ, w / (maxX - minX), h / (maxY - minY));
  return {
    z,
    x: inset.left + w / 2 - ((minX + maxX) / 2) * z,
    y: inset.top + h / 2 - ((minY + maxY) / 2) * z,
  };
}

export function centreOn(
  point: Point,
  view: Size,
  z: number,
  coveredBottom = 0,
  coveredRight = 0
): Camera {
  return {
    z,
    x: (view.width - coveredRight) / 2 - point.x * z,
    y: (view.height - coveredBottom) / 2 - point.y * z,
  };
}

export function starMapZoomBounds(worldSize: number, view: Size): ZoomBounds {
  const span = worldSize + 2 * WORLD_PADDING;
  return {
    min: Math.min(view.width / span, view.height / span),
    max: view.width / MAX_ZOOM_SPAN_PX,
  };
}

export const easeInOut = (p: number): number =>
  p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;

export function flyFrame(from: Camera, to: Camera, view: Size, t: number): Camera {
  if (t <= 0) return from;
  const cx = view.width / 2;
  const cy = view.height / 2;
  const fx = (cx - from.x) / from.z;
  const fy = (cy - from.y) / from.z;
  const tx = (cx - to.x) / to.z;
  const ty = (cy - to.y) / to.z;
  const z = from.z * (to.z / from.z) ** t;
  const wx = fx + (tx - fx) * t;
  const wy = fy + (ty - fy) * t;
  return { z, x: cx - wx * z, y: cy - wy * z };
}

export type CameraIntent =
  | { kind: 'system'; id: number; minZ: number }
  | { kind: 'fit'; ids: readonly number[] }
  | { kind: 'home'; fitIds: readonly number[] | null; homeId: number | null };

export interface CameraScene {
  model: { byId: ReadonlyMap<number, Point>; systems: readonly Point[] };
  size: Size;
  cover: Insets;
  bounds: ZoomBounds;
}

export function targetCamera(intent: CameraIntent, scene: CameraScene): Camera | null {
  const { model, size, cover, bounds } = scene;
  if (intent.kind === 'system') {
    const s = model.byId.get(intent.id);
    if (!s) return null;
    return centreOn(s, size, Math.max(intent.minZ, focusZoom(size)), cover.bottom, cover.right);
  }
  if (intent.kind === 'fit') {
    const pts = intent.ids.flatMap((id) => model.byId.get(id) ?? []);
    if (pts.length < 2) return null;
    const inset = {
      top: FIT_INSET.top + cover.top,
      right: FIT_INSET.right + cover.right,
      bottom: FIT_INSET.bottom + cover.bottom,
      left: FIT_INSET.left + cover.left,
    };
    return boundsCamera(pts, size, inset, bounds.max);
  }
  const fitted = intent.fitIds && targetCamera({ kind: 'fit', ids: intent.fitIds }, scene);
  if (fitted) return fitted;
  const home = intent.homeId === null ? undefined : model.byId.get(intent.homeId);
  if (home) return centreOn(home, size, focusZoom(size), cover.bottom);
  return boundsCamera(model.systems, size, WORLD_INSET, bounds.max);
}
