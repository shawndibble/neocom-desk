import { describe, expect, it } from 'vitest';
import type { Hull } from '@eveshipfit/hologram';
import { dropFloatingPieces } from './floatingPieces';

function hullOf(shells: { at: number[]; size: number }[]): Hull {
  const vertexData: number[] = [];
  const indices: number[] = [];
  for (const { at, size } of shells) {
    const first = vertexData.length / 8;
    for (const [x, y, z] of [
      [0, 0, 0],
      [size, 0, 0],
      [0, size, 0],
    ]) {
      vertexData.push(at[0]! + x!, at[1]! + y!, at[2]! + z!, 0, 0, 1, 0, 0);
    }
    indices.push(first, first + 1, first + 2);
  }
  return {
    centre: [0, 0, 0],
    size: 100,
    radius: 100,
    origin: [0, 0, 0],
    step: 1,
    positions: 0,
    vertices: vertexData.length / 8,
    parts: [{ triangles: shells.length }],
    vertexData: Float32Array.from(vertexData),
    indices: Uint32Array.from(indices),
  };
}

describe('dropFloatingPieces', () => {
  it('drops a small piece far from everything else, and keeps one beside the hull', () => {
    const hull = hullOf([
      { at: [0, 0, 0], size: 50 },
      { at: [52, 0, 0], size: 2 },
      { at: [0, -40, 0], size: 2 },
    ]);
    const result = dropFloatingPieces(hull);
    expect(result.parts).toEqual([{ triangles: 2 }]);
    expect(result.indices.length).toBe(6);
    expect(result.source).toEqual({ triangles: Uint32Array.from([0, 1]), parts: [3] });
  });

  it('returns the same hull when nothing floats', () => {
    const hull = hullOf([
      { at: [0, 0, 0], size: 50 },
      { at: [52, 0, 0], size: 2 },
    ]);
    expect(dropFloatingPieces(hull)).toBe(hull);
  });
});
