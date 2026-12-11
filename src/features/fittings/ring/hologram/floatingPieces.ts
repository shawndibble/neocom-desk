import type { Hull } from '@eveshipfit/hologram';
import type { TriangleSource } from './areaDraws';

export interface ShownHull extends Hull {
  source?: TriangleSource;
}

const FLOATING_TRIANGLES = 100;
const FLOATING_GAP = 0.03;
const STRIDE = 8;

interface Piece {
  triangles: number;
  min: number[];
  max: number[];
}

function gap(a: Piece, b: Piece): number {
  let widest = 0;
  for (let axis = 0; axis < 3; axis++) {
    widest = Math.max(widest, a.min[axis]! - b.max[axis]!, b.min[axis]! - a.max[axis]!);
  }
  return widest;
}

export function dropFloatingPieces(hull: Hull, data = hull.vertexData): ShownHull {
  const { indices, vertices } = hull;
  const welded = new Map<string, number>();
  const spot = new Array<number>(vertices);
  for (let i = 0; i < vertices; i++) {
    const key = `${data[i * STRIDE]},${data[i * STRIDE + 1]},${data[i * STRIDE + 2]}`;
    let id = welded.get(key);
    if (id === undefined) {
      id = welded.size;
      welded.set(key, id);
    }
    spot[i] = id;
  }
  const parent = Array.from({ length: welded.size }, (_, i) => i);
  const root = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]!]!;
      x = parent[x]!;
    }
    return x;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const first = root(spot[indices[i]!]!);
    for (const corner of [1, 2]) {
      const other = root(spot[indices[i + corner]!]!);
      if (other !== first) parent[other] = first;
    }
  }
  const pieces = new Map<number, Piece>();
  for (let i = 0; i < vertices; i++) {
    const id = root(spot[i]!);
    let piece = pieces.get(id);
    if (piece === undefined) {
      piece = {
        triangles: 0,
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
      };
      pieces.set(id, piece);
    }
    for (let axis = 0; axis < 3; axis++) {
      const value = data[i * STRIDE + axis]!;
      piece.min[axis] = Math.min(piece.min[axis]!, value);
      piece.max[axis] = Math.max(piece.max[axis]!, value);
    }
  }
  for (let i = 0; i < indices.length; i += 3) pieces.get(root(spot[indices[i]!]!))!.triangles += 1;
  const all = [...pieces.values()];
  const threshold = FLOATING_GAP * hull.size;
  const floating = new Set<number>();
  for (const [id, piece] of pieces) {
    if (piece.triangles >= FLOATING_TRIANGLES) continue;
    if (all.every((other) => other === piece || gap(piece, other) > threshold)) floating.add(id);
  }
  if (floating.size === 0) return hull;
  const kept: number[] = [];
  const from: number[] = [];
  const parts = hull.parts.map(() => ({ triangles: 0 }));
  let triangle = 0;
  hull.parts.forEach(({ triangles }, part) => {
    for (let t = 0; t < triangles; t++, triangle++) {
      const base = triangle * 3;
      if (floating.has(root(spot[indices[base]!]!))) continue;
      kept.push(indices[base]!, indices[base + 1]!, indices[base + 2]!);
      from.push(triangle);
      parts[part]!.triangles += 1;
    }
  });
  const source = {
    triangles: Uint32Array.from(from),
    parts: hull.parts.map(({ triangles }) => triangles),
  };
  return { ...hull, indices: Uint32Array.from(kept), parts, source };
}
