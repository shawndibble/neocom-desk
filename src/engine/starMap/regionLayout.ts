import type { MapEdge, MapSystem, StarMapModel } from './model';

interface Point {
  x: number;
  y: number;
}

export const REGION_FRAME = 1000;
export const REGION_GAP = 90;
const PASSES = 300;
const SETTLE_PASSES = 60;
const ANCHOR_PULL = 0.05;
const GOLDEN_ANGLE = 2.399963;

function fitToFrame(start: readonly Point[]): Point[] {
  const xs = start.map((p) => p.x);
  const ys = start.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
  const k = REGION_FRAME / span;
  return start.map((p) => ({ x: (p.x - minX) * k, y: (p.y - minY) * k }));
}

function pushApart(pts: Point[], gap: number): boolean {
  const shift = pts.map(() => ({ x: 0, y: 0 }));
  let moved = false;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      let dx = pts[j].x - pts[i].x;
      let dy = pts[j].y - pts[i].y;
      const d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      if (d < 1e-6) {
        const angle = (i + 1) * (j + 1) * GOLDEN_ANGLE;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
      } else {
        dx /= d;
        dy /= d;
      }
      const push = (gap - d) / 2 + 1e-3;
      shift[i].x -= dx * push;
      shift[i].y -= dy * push;
      shift[j].x += dx * push;
      shift[j].y += dy * push;
      moved = true;
    }
  }
  pts.forEach((p, i) => {
    p.x += shift[i].x;
    p.y += shift[i].y;
  });
  return moved;
}

export function regionLayout(
  start: readonly Point[],
  gap: number
): { points: Point[]; size: number } {
  if (start.length === 0) return { points: [], size: REGION_FRAME };
  const anchors = fitToFrame(start);
  const pts = anchors.map((p) => ({ ...p }));
  for (let pass = 0; pass < PASSES; pass++) {
    const settling = pass >= PASSES - SETTLE_PASSES;
    if (!settling)
      pts.forEach((p, i) => {
        p.x += (anchors[i].x - p.x) * ANCHOR_PULL;
        p.y += (anchors[i].y - p.y) * ANCHOR_PULL;
      });
    if (!pushApart(pts, gap) && settling) break;
  }
  const minX = Math.min(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const points = pts.map((p) => ({ x: p.x - minX, y: p.y - minY }));
  return { points, size: Math.max(...points.flatMap((p) => [p.x, p.y])) || REGION_FRAME };
}

const built = new WeakMap<StarMapModel, Map<number, StarMapModel>>();

export function regionModel(model: StarMapModel, regionId: number): StarMapModel {
  let byRegion = built.get(model);
  if (!byRegion) built.set(model, (byRegion = new Map()));
  const cached = byRegion.get(regionId);
  if (cached) return cached;
  const members = model.systems.filter((s) => s.regionId === regionId);
  const { points, size } = regionLayout(members, REGION_GAP);
  const systems: MapSystem[] = members.map((s, i) => ({ ...s, ...points[i] }));
  const byId = new Map(systems.map((s) => [s.id, s]));
  const edges: MapEdge[] = model.edges.flatMap((e) => {
    const a = byId.get(e.a.id);
    const b = byId.get(e.b.id);
    return a && b ? [{ a, b, kind: e.kind }] : [];
  });
  const n = systems.length || 1;
  const view: StarMapModel = {
    ...model,
    regionView: true,
    size,
    systems,
    byId,
    indexOf: new Map(systems.map((s, i) => [s.id, i])),
    edges,
    neighbours: new Map(
      systems.map((s) => [s.id, (model.neighbours.get(s.id) ?? []).filter((id) => byId.has(id))])
    ),
    regions: [
      {
        id: regionId,
        name: model.regionName(regionId),
        x: systems.reduce((sum, s) => sum + s.x, 0) / n,
        y: systems.reduce((sum, s) => sum + s.y, 0) / n,
      },
    ],
  };
  byRegion.set(regionId, view);
  return view;
}
