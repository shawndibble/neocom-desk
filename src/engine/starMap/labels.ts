import type { Size } from './camera';

export interface LabelCandidate {
  id: number;
  x: number;
  y: number;
  width: number;
  strong: boolean;
  height?: number;
}

export interface PlacedLabel {
  id: number;
  x: number;
  y: number;
}

export const LABEL_HEIGHT = 14;
const STRONG_OFFSETS = [0, LABEL_HEIGHT - 1, 1 - LABEL_HEIGHT, 2 * (LABEL_HEIGHT - 1)];
const CELL = 64;
const PAD = 2;
const AREA_PER_NAME_PX = 7000 / 3;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function placeLabels(
  candidates: readonly LabelCandidate[],
  blocked: readonly Box[] = []
): PlacedLabel[] {
  const grid = new Map<string, Box[]>();
  const cells = (b: Box) => {
    const out: string[] = [];
    for (let cx = Math.floor(b.x / CELL); cx <= Math.floor((b.x + b.w) / CELL); cx++)
      for (let cy = Math.floor(b.y / CELL); cy <= Math.floor((b.y + b.h) / CELL); cy++)
        out.push(`${cx},${cy}`);
    return out;
  };
  const clashes = (b: Box) =>
    cells(b).some((key) =>
      (grid.get(key) ?? []).some(
        (o) => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h
      )
    );
  const add = (b: Box) => {
    for (const key of cells(b)) grid.set(key, [...(grid.get(key) ?? []), b]);
  };
  blocked.forEach(add);
  const placed: PlacedLabel[] = [];
  for (const c of candidates) {
    for (const dy of c.strong ? STRONG_OFFSETS : [0]) {
      const h = c.height ?? LABEL_HEIGHT;
      const box = { x: c.x - PAD, y: c.y + dy - h / 2, w: c.width + 2 * PAD, h };
      if (clashes(box)) continue;
      add(box);
      placed.push({ id: c.id, x: c.x, y: c.y + dy });
      break;
    }
  }
  return placed;
}

export function roomForNames(visibleSystems: number, view: Size): boolean {
  return visibleSystems <= (view.width * view.height) / AREA_PER_NAME_PX;
}

export function labelOrder(
  visible: readonly number[],
  rank: ReadonlyMap<number, number>,
  zoomIds: ReadonlySet<number>,
  room: boolean
): { important: number[]; rest: number[] } {
  const important = visible
    .filter((id) => rank.has(id))
    .sort((a, b) => rank.get(a)! - rank.get(b)!);
  if (!room) return { important, rest: [] };
  const rest = visible.filter((id) => !rank.has(id));
  return {
    important,
    rest: [...rest.filter((id) => zoomIds.has(id)), ...rest.filter((id) => !zoomIds.has(id))],
  };
}
