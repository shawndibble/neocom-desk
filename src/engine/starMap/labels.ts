import type { Size } from './camera';

export interface LabelCandidate {
  id: number;
  x: number;
  y: number;
  width: number;
  strong: boolean;
  height?: number;
  shortWidth?: number;
  short?: boolean;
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

export function placeLabels<C extends LabelCandidate>(
  candidates: readonly C[],
  blocked: readonly Box[] = []
): C[] {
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
    for (const key of cells(b)) {
      const cell = grid.get(key);
      if (cell) cell.push(b);
      else grid.set(key, [b]);
    }
  };
  blocked.forEach(add);
  const fit = (c: C): C | null => {
    for (const dy of c.strong ? STRONG_OFFSETS : [0]) {
      const h = c.height ?? LABEL_HEIGHT;
      const box = { x: c.x - PAD, y: c.y + dy - h / 2, w: c.width + 2 * PAD, h };
      if (clashes(box)) continue;
      add(box);
      return { ...c, y: c.y + dy };
    }
    return null;
  };
  const placed: C[] = [];
  for (const c of candidates) {
    const p =
      fit(c) ??
      (c.shortWidth === undefined ? null : fit({ ...c, width: c.shortWidth, short: true }));
    if (p) placed.push(p);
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

export interface LabelSource {
  labelIds?: readonly number[];
  labelGap?: number;
  labelNotes?: ReadonlyMap<number, string>;
  focusNotes?: ReadonlyMap<number, string>;
}

export function labelMarks(input: {
  selectedId: number | null;
  neighbourIds: readonly number[];
  hoverId: number | null;
  sources: readonly LabelSource[];
}): {
  rank: ReadonlyMap<number, number>;
  gap: ReadonlyMap<number, number>;
  notes: ReadonlyMap<number, string>;
} {
  const rank = new Map<number, number>();
  const gap = new Map<number, number>();
  const notes = new Map<number, string>();
  const mark = (id: number | null, r: number) => {
    if (id !== null && !rank.has(id)) rank.set(id, r);
  };
  const focused = new Set([input.selectedId, input.hoverId]);
  const focusNotes = new Map<number, string>();
  mark(input.selectedId, 0);
  for (const o of input.sources) {
    for (const id of o.labelIds ?? []) {
      mark(id, 1);
      if (o.labelGap) gap.set(id, Math.max(gap.get(id) ?? 0, o.labelGap));
    }
    for (const [id, note] of o.labelNotes ?? []) notes.set(id, note);
    for (const [id, note] of o.focusNotes ?? []) if (focused.has(id)) focusNotes.set(id, note);
  }
  for (const id of input.neighbourIds) mark(id, 2);
  mark(input.hoverId, 2);
  for (const [id, note] of focusNotes) {
    const before = notes.get(id);
    notes.set(id, before ? `${before} · ${note}` : note);
  }
  return { rank, gap, notes };
}
