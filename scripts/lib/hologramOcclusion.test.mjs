import { describe, expect, it } from 'vitest';
import { OCCLUSION_WIDE, occlusionRows, vertexOcclusion } from './hologramOcclusion.mjs';

const BIAS = 0.001;

function mesh(vertices, triangles) {
  const vertexData = new Float32Array(vertices.length * 8);
  vertices.forEach(([position, normal], i) =>
    vertexData.set([...position, ...normal, 0, 0], i * 8)
  );
  return { vertexData, indices: Uint32Array.from(triangles.flat()), vertices: vertices.length };
}

function quad(corners, normal) {
  const [a, b, c] = corners;
  const [e1, e2] = [b, c].map((corner) => corner.map((value, axis) => value - a[axis]));
  const faces =
    (e1[1] * e2[2] - e1[2] * e2[1]) * normal[0] +
    (e1[2] * e2[0] - e1[0] * e2[2]) * normal[1] +
    (e1[0] * e2[1] - e1[1] * e2[0]) * normal[2];
  return {
    vertices: corners.map((corner) => [corner, normal]),
    triangles:
      faces > 0
        ? [
            [0, 1, 2],
            [0, 2, 3],
          ]
        : [
            [0, 2, 1],
            [0, 3, 2],
          ],
  };
}

function joined(...pieces) {
  const vertices = [];
  const triangles = [];
  for (const piece of pieces) {
    const base = vertices.length;
    vertices.push(...piece.vertices);
    triangles.push(...piece.triangles.map((triangle) => triangle.map((corner) => corner + base)));
  }
  return mesh(vertices, triangles);
}

const sheet = (half, height, normal) =>
  quad(
    [
      [-half, height, -half],
      [-half, height, half],
      [half, height, half],
      [half, height, -half],
    ],
    normal
  );
const floor = (half, height = 0) => sheet(half, height, [0, 1, 0]);
const ceiling = (half, height) => sheet(half, height, [0, -1, 0]);

function box(low, high) {
  const side = (axis, at, sign) => {
    const [u, v] = [0, 1, 2].filter((other) => other !== axis);
    const corner = (a, b) => {
      const point = [0, 0, 0];
      point[axis] = at;
      point[u] = a;
      point[v] = b;
      return point;
    };
    const normal = [0, 0, 0];
    normal[axis] = sign;
    return quad(
      [corner(low, low), corner(low, high), corner(high, high), corner(high, low)],
      normal
    );
  };
  return [0, 1, 2].flatMap((axis) => [side(axis, low, -1), side(axis, high, 1)]);
}

const probe = (position, normal) => ({ vertices: [[position, normal]], triangles: [] });

function well(depth) {
  const wall = (a, b, normal) =>
    quad(
      [
        [a[0], 0, a[1]],
        [b[0], 0, b[1]],
        [b[0], depth, b[1]],
        [a[0], depth, a[1]],
      ],
      normal
    );
  return [
    floor(1),
    wall([-1, -1], [-1, 1], [1, 0, 0]),
    wall([1, 1], [1, -1], [-1, 0, 0]),
    wall([-1, 1], [1, 1], [0, 0, -1]),
    wall([1, -1], [-1, -1], [0, 0, 1]),
  ];
}

function squareOverhead(side, height) {
  const x = side / 2 / height;
  const root = Math.sqrt(1 + x * x);
  return (4 / (2 * Math.PI)) * 2 * (x / root) * Math.atan(x / root);
}

function ball(radius, step, faceted) {
  const SIDES = 8;
  const RINGS = 6;
  const snapped = (value) => Math.round(value / step) * step;
  const at = (ring, side) => {
    const tilt = (ring / RINGS) * Math.PI;
    const turn = (side / SIDES) * 2 * Math.PI;
    return [Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn)];
  };
  const faces = [];
  for (let ring = 0; ring < RINGS; ring++)
    for (let side = 0; side < SIDES; side++) {
      const [a, b, c, d] = [
        at(ring, side),
        at(ring, side + 1),
        at(ring + 1, side + 1),
        at(ring + 1, side),
      ];
      if (ring > 0) faces.push([a, b, c]);
      if (ring < RINGS - 1) faces.push([a, c, d]);
    }
  const vertices = [];
  const triangles = faces.map((corners) => {
    const middle = [0, 1, 2].map((axis) => corners.reduce((sum, corner) => sum + corner[axis], 0));
    const placed = corners.map((corner) => corner.map((value) => snapped(value * radius)));
    const [a, b, c] = placed;
    const [e1, e2] = [b, c].map((corner) => corner.map((value, axis) => value - a[axis]));
    const out =
      (e1[1] * e2[2] - e1[2] * e2[1]) * middle[0] +
      (e1[2] * e2[0] - e1[0] * e2[2]) * middle[1] +
      (e1[0] * e2[1] - e1[1] * e2[0]) * middle[2];
    const base = vertices.length;
    placed.forEach((position, i) => vertices.push([position, faceted ? middle : corners[i]]));
    return out > 0 ? [base, base + 1, base + 2] : [base, base + 2, base + 1];
  });
  return mesh(vertices, triangles);
}

describe('vertexOcclusion', () => {
  it.each([
    ['rounded', false],
    ['faceted', true],
  ])(
    'leaves a coarse %s ball open all over, stored in steps the size of the bias',
    (_, faceted) => {
      const step = 200 / 4095;
      const open = vertexOcclusion(ball(100, step, faceted), step);
      expect(Math.min(...open)).toBeGreaterThanOrEqual(250);
    }
  );

  it('leaves a surface with nothing over it fully open', () => {
    expect([...vertexOcclusion(joined(floor(1)), BIAS)]).toEqual([255, 255, 255, 255]);
  });

  it('closes a point under a roof far wider than it is high', () => {
    const roofed = joined(probe([0, 0, 0], [0, 1, 0]), ceiling(1000, 0.5));
    expect(vertexOcclusion(roofed, BIAS)[0]).toBe(0);
  });

  it('ignores what is behind the surface', () => {
    const backed = joined(probe([0, 0, 0], [0, 1, 0]), floor(1000, -0.5));
    expect(vertexOcclusion(backed, BIAS)[0]).toBe(255);
  });

  it('is not closed by the back of a surface', () => {
    const backed = joined(probe([0, 0, 0], [0, 1, 0]), floor(1000, 0.5));
    expect(vertexOcclusion(backed, BIAS)[0]).toBe(255);
  });

  it('shades a vertex buried in another part by what is outside that part', () => {
    const buried = joined(probe([0, 0, 0], [0, 1, 0]), ...box(-0.2, 0.2));
    expect(vertexOcclusion(buried, BIAS)[0]).toBe(255);
    const under = joined(probe([0, 0, 0], [0, 1, 0]), ...box(-0.2, 0.2), ceiling(1000, 0.5));
    expect(vertexOcclusion(under, BIAS)[0]).toBe(0);
  });

  it.each([0.5, 1, 3])(
    'opens the floor of a well %f deep by the share of the sky its mouth takes',
    (depth) => {
      const sunk = joined(probe([0, 0, 0], [0, 1, 0]), ...well(depth));
      expect(vertexOcclusion(sunk, BIAS)[0] / 255).toBeCloseTo(squareOverhead(2, depth), 1);
    }
  );

  it('darkens the foot of a wall more than its top', () => {
    const sunk = joined(...well(2));
    const open = vertexOcclusion(sunk, BIAS);
    const [foot, , top] = [open[4], open[5], open[6]];
    expect(foot).toBeLessThan(top);
    expect(top).toBeLessThan(160);
  });

  it('gives two vertices at one place with one normal the same value', () => {
    const sunk = joined(
      probe([0.3, 0, 0.2], [0, 1, 0]),
      probe([0.3, 0, 0.2], [0, 1, 0]),
      ...well(1)
    );
    const open = vertexOcclusion(sunk, BIAS);
    expect(open[0]).toBe(open[1]);
    expect(open[0]).toBeGreaterThan(0);
    expect(open[0]).toBeLessThan(255);
  });

  it('is the same every time', () => {
    const sunk = joined(probe([0.4, 0, -0.1], [0, 1, 0]), ...well(1));
    expect(vertexOcclusion(sunk, BIAS)).toEqual(vertexOcclusion(sunk, BIAS));
  });

  it('leaves a vertex without a normal open', () => {
    const bare = joined(probe([0, 0, 0], [0, 0, 0]), ceiling(1000, 0.5));
    expect(vertexOcclusion(bare, BIAS)[0]).toBe(255);
  });
});

describe('occlusionRows', () => {
  it('lays the vertices out in rows of a fixed width, the rest open', () => {
    const open = Uint8Array.from({ length: OCCLUSION_WIDE + 2 }, (_, i) => i % 200);
    const { wide, high, bytes } = occlusionRows(open);
    expect([wide, high]).toEqual([OCCLUSION_WIDE, 2]);
    expect(bytes).toHaveLength(OCCLUSION_WIDE * 2);
    expect([...bytes.subarray(0, 3)]).toEqual([0, 1, 2]);
    expect([...bytes.subarray(OCCLUSION_WIDE, OCCLUSION_WIDE + 4)]).toEqual([
      OCCLUSION_WIDE % 200,
      (OCCLUSION_WIDE + 1) % 200,
      255,
      255,
    ]);
  });
});
