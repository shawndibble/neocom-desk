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

  it('judges the pieces where it is told they are, and keeps the hull it was given', () => {
    const hull = hullOf([
      { at: [0, 0, 0], size: 50 },
      { at: [52, 0, 0], size: 2 },
      { at: [0, -40, 0], size: 2 },
    ]);
    const posed = Float32Array.from(hull.vertexData);
    for (const vertex of [3, 4, 5]) posed[vertex * 8] = posed[vertex * 8]! + 40;
    for (const vertex of [6, 7, 8]) posed[vertex * 8 + 1] = posed[vertex * 8 + 1]! + 39;
    const result = dropFloatingPieces(hull, [posed]);
    expect(result.source).toEqual({ triangles: Uint32Array.from([0, 2]), parts: [3] });
    expect(result.vertexData).toBe(hull.vertexData);
  });

  it('keeps a piece that any of the placings seats on the hull', () => {
    const hull = hullOf([
      { at: [0, 0, 0], size: 50 },
      { at: [90, 0, 0], size: 2 },
      { at: [0, -40, 0], size: 2 },
      { at: [0, 0, 1], size: 50 },
    ]);
    const seated = Float32Array.from(hull.vertexData);
    for (const vertex of [3, 4, 5]) seated[vertex * 8] = seated[vertex * 8]! - 38;
    expect(dropFloatingPieces(hull, [hull.vertexData]).parts).toEqual([{ triangles: 2 }]);
    const result = dropFloatingPieces(hull, [hull.vertexData, seated]);
    expect(result.source).toEqual({ triangles: Uint32Array.from([0, 1, 3]), parts: [4] });
  });

  it('keeps as one piece what is joined as bound, though a placing pulls it apart', () => {
    const hull = hullOf([
      { at: [0, 0, 0], size: 50 },
      { at: [50, 0, 0], size: 2 },
      { at: [0, 0, 1], size: 50 },
    ]);
    const apart = Float32Array.from(hull.vertexData);
    for (const vertex of [3, 4, 5]) apart[vertex * 8] = apart[vertex * 8]! + 40;
    expect(dropFloatingPieces(hull, [apart])).toBe(hull);
  });

  it('returns the same hull when nothing floats', () => {
    const hull = hullOf([
      { at: [0, 0, 0], size: 50 },
      { at: [52, 0, 0], size: 2 },
    ]);
    expect(dropFloatingPieces(hull)).toBe(hull);
  });
});
