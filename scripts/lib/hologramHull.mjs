import { gzipSync } from 'node:zlib';
import {
  NORMAL_STEPS,
  POSITION_STEPS,
  UV_STEPS,
  VALUE_BYTES,
  VERTEX_COLUMNS,
} from '../../src/features/fittings/ring/hologram/hull.ts';

const MAX_UV = 15;
const POSITION_KEY = POSITION_STEPS + 1;
const NORMAL_KEY = NORMAL_STEPS + 1;
const UV_KEY = 2 * MAX_UV * UV_STEPS + 1;

export function packHull({ centre, size, vertices, parts }) {
  const axes = [0, 1, 2].map((axis) => vertices.map(({ position }) => position[axis]));
  const origin = axes.map((values) => values.reduce((a, b) => Math.min(a, b)));
  const end = axes.map((values) => values.reduce((a, b) => Math.max(a, b)));
  const step = Math.max(...end.map((value, i) => value - origin[i])) / POSITION_STEPS || 1;

  const rounded = vertices.map(({ position, normal, uv }) => ({
    position: position.map((value, i) => Math.round((value - origin[i]) / step)),
    rest: [
      ...fold(normal),
      ...uv.map((value) => Math.round(Math.max(-MAX_UV, Math.min(MAX_UV, value)) * UV_STEPS)),
    ],
  }));
  const positionIds = identify(
    rounded.map(({ position: [x, y, z] }) => (x * POSITION_KEY + y) * POSITION_KEY + z)
  );
  const offset = MAX_UV * UV_STEPS;
  const restIds = identify(
    rounded.map(
      ({ rest: [column, row, u, v] }) =>
        ((column * NORMAL_KEY + row) * UV_KEY + u + offset) * UV_KEY + v + offset
    )
  );
  const restCount = restIds.reduce((a, b) => Math.max(a, b), 0) + 1;
  const vertexIds = identify(Array.from(positionIds, (id, i) => id * restCount + restIds[i]));

  const corners = [];
  const packedParts = [];
  const normalMaps = [];
  for (const [normalMap, all] of parts) {
    const triangles = all.filter(([a, b, c]) => {
      const [first, second, third] = [positionIds[a], positionIds[b], positionIds[c]];
      return first !== second && second !== third && first !== third;
    });
    if (triangles.length === 0) continue;
    for (const triangle of alongSurface(triangles, vertexIds)) corners.push(...triangle);
    packedParts.push({ triangles: triangles.length });
    normalMaps.push(normalMap);
  }

  const vertex = number(corners.map((i) => vertexIds[i]));
  const newVertices = vertex.first.map((i) => corners[i]);
  const position = number(newVertices.map((i) => positionIds[i]));
  const newPositions = position.first.map((i) => newVertices[i]);

  const header = {
    centre,
    size,
    radius: newPositions
      .map((i) => Math.hypot(...vertices[i].position.map((value, axis) => value - centre[axis])))
      .reduce((a, b) => Math.max(a, b), 0),
    origin,
    step,
    positions: newPositions.length,
    vertices: newVertices.length,
    parts: packedParts,
  };
  const values = [
    vertex.back,
    position.back,
    ...origin.map((_, axis) => differences(newPositions.map((i) => rounded[i].position[axis]))),
    ...Array.from({ length: VERTEX_COLUMNS }, (_, column) =>
      differences(newVertices.map((i) => rounded[i].rest[column]))
    ),
  ].flat();
  const limit = 2 ** (8 * VALUE_BYTES);
  if (values.some((value) => value >= limit))
    throw new Error(`A value needs more than ${VALUE_BYTES} bytes`);

  const json = Buffer.from(JSON.stringify(header));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const planes = Array.from({ length: VALUE_BYTES }, (_, byte) =>
    Buffer.from(values.map((value) => (value >> (8 * byte)) & 255))
  );
  return { bytes: gzipSync(Buffer.concat([length, json, ...planes]), { level: 9 }), normalMaps };
}

function alongSurface(triangles, ids) {
  const known = new Map();
  const unique = [];
  const numbered = triangles.map((triangle) => {
    let id = known.get(triangle);
    if (id === undefined) {
      id = unique.length;
      known.set(triangle, id);
      unique.push(triangle);
    }
    return id;
  });

  const edge = (triangle, i) => {
    const a = ids[triangle[i]];
    const b = ids[triangle[(i + 1) % 3]];
    return a < b ? a * ids.length + b : b * ids.length + a;
  };
  const byEdge = new Map();
  triangles.forEach((triangle, i) => {
    for (let corner = 0; corner < 3; corner++) {
      const key = edge(triangle, corner);
      const list = byEdge.get(key);
      if (list === undefined) byEdge.set(key, [numbered[i]]);
      else list.push(numbered[i]);
    }
  });

  const ordered = [];
  const done = new Uint8Array(unique.length);
  for (const start of numbered) {
    const stack = [start];
    while (stack.length > 0) {
      const id = stack.pop();
      if (done[id]) continue;
      done[id] = 1;
      const triangle = unique[id];
      ordered.push(triangle);
      for (let corner = 0; corner < 3; corner++) {
        for (const other of byEdge.get(edge(triangle, corner))) stack.push(other);
      }
    }
  }
  return ordered;
}

function identify(keys) {
  const ids = new Map();
  return Int32Array.from(keys, (key) => {
    let id = ids.get(key);
    if (id === undefined) {
      id = ids.size;
      ids.set(key, id);
    }
    return id;
  });
}

function number(ids) {
  const numbers = new Map();
  const first = [];
  const back = ids.map((id, i) => {
    const known = numbers.get(id);
    if (known !== undefined) return numbers.size - known;
    numbers.set(id, numbers.size);
    first.push(i);
    return 0;
  });
  return { back, first };
}

function differences(values) {
  return values.map((value, i) => {
    const difference = value - (values[i - 1] ?? 0);
    return difference < 0 ? -2 * difference - 1 : 2 * difference;
  });
}

function fold(normal) {
  const length = normal.reduce((sum, value) => sum + Math.abs(value), 0) || 1;
  const [x, y, z] = normal.map((value) => value / length);
  const [column, row] =
    z >= 0 ? [x, y] : [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  return [column, row].map((value) => Math.round(((value + 1) / 2) * NORMAL_STEPS));
}
