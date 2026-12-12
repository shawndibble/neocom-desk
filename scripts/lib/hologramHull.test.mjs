import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { packHull } from './hologramHull.mjs';
import { unpackHull } from '../../src/features/fittings/ring/hologram/hull.ts';

const unpacked = (bytes) => {
  const raw = gunzipSync(bytes);
  return unpackHull(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
};

const vertex = (position, normal = [0, 0, 1], uv = [0, 0]) => ({ position, normal, uv });

describe('packHull', () => {
  it('keeps positions, normals and uvs within a step', () => {
    const mesh = {
      centre: [0, 0, 0],
      size: 10,
      vertices: [
        vertex([-1000, 0, 0], [1, 0, 0], [0.25, 0.5]),
        vertex([1000, 0.01, 0], [0, 1, 0], [1, -2]),
        vertex([0, 500, -250], [0, 0, -1], [3.5, 0]),
      ],
      parts: new Map([['res:/a_ngm.dds', [[0, 1, 2]]]]),
    };
    const { bytes, normalMaps } = packHull(mesh);
    const hull = unpacked(bytes);
    expect(normalMaps).toEqual(['res:/a_ngm.dds']);
    expect(hull.parts).toEqual([{ triangles: 1 }]);
    expect(hull.radius).toBeCloseTo(1000, 0);
    const read = [...hull.indices].map((i) =>
      Array.from(hull.vertexData.subarray(i * 8, i * 8 + 8))
    );
    const byX = read.sort((a, b) => a[0] - b[0]);
    const want = [
      [-1000, 0, 0, 1, 0, 0, 0.25, 0.5],
      [0, 500, -250, 0, 0, -1, 3.5, 0],
      [1000, 0.01, 0, 0, 1, 0, 1, -2],
    ];
    byX.forEach((got, i) => {
      for (let axis = 0; axis < 3; axis++)
        expect(Math.abs(got[axis] - want[i][axis])).toBeLessThan(hull.step);
      for (let axis = 3; axis < 6; axis++) expect(got[axis]).toBeCloseTo(want[i][axis], 1);
      expect(got[6]).toBeCloseTo(want[i][6], 2);
      expect(got[7]).toBeCloseTo(want[i][7], 2);
    });
  });

  it('keeps detail a twelfth of a metre apart on a two-kilometre hull', () => {
    const mesh = {
      centre: [0, 0, 0],
      size: 1000,
      vertices: [
        vertex([-1000, 0, 0]),
        vertex([1000, 0, 0]),
        vertex([0, 1, 0]),
        vertex([0, 1, 0.08]),
      ],
      parts: new Map([
        [
          'res:/a_ngm.dds',
          [
            [0, 1, 2],
            [0, 2, 3],
          ],
        ],
      ]),
    };
    expect(unpacked(packHull(mesh).bytes).parts).toEqual([{ triangles: 2 }]);
  });

  it('drops triangles whose corners round to one point, and parts left empty', () => {
    const mesh = {
      centre: [0, 0, 0],
      size: 1,
      vertices: [vertex([0, 0, 0]), vertex([1, 0, 0]), vertex([0, 1, 0]), vertex([0, 0, 0])],
      parts: new Map([
        ['res:/a_ngm.dds', [[0, 1, 2]]],
        ['res:/b_ngm.dds', [[0, 3, 1]]],
      ]),
    };
    const { bytes, normalMaps } = packHull(mesh);
    expect(normalMaps).toEqual(['res:/a_ngm.dds']);
    expect(unpacked(bytes).parts).toEqual([{ triangles: 1 }]);
  });

  it('reads back a hull with more vertices than two bytes can count', () => {
    const vertices = [];
    const triangles = [];
    for (let i = 0; i < 70_000; i++) {
      const [x, y] = [i % 300, Math.floor(i / 300)];
      vertices.push(vertex([x, y, 0]), vertex([x, y, 1]), vertex([x, y, 2]));
      triangles.push([i * 3, i * 3 + 1, i * 3 + 2]);
    }
    const mesh = { centre: [0, 0, 0], size: 1, vertices, parts: new Map([['res:/a', triangles]]) };
    const hull = unpacked(packHull(mesh).bytes);
    expect(hull.vertices).toBe(210_000);
    expect(hull.indices.length).toBe(210_000);
    expect(hull.indices.reduce((a, b) => Math.max(a, b))).toBe(209_999);
  });
});
