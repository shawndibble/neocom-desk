import { HULL_STRIDE } from './hologramSkins.mjs';

export const OCCLUSION_WIDE = 256;
const RAYS = 64;
const LEAF_TRIANGLES = 4;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const OPEN = 255;
const TINY = 1e-30;

function skyDirections() {
  const directions = new Float64Array(RAYS * 3);
  for (let i = 0; i < RAYS; i++) {
    const out = (i + 0.5) / RAYS;
    const round = Math.sqrt(out);
    directions[i * 3] = round * Math.cos(i * GOLDEN_ANGLE);
    directions[i * 3 + 1] = round * Math.sin(i * GOLDEN_ANGLE);
    directions[i * 3 + 2] = Math.sqrt(1 - out);
  }
  return directions;
}

function triangleTree({ vertexData, indices }) {
  const count = indices.length / 3;
  const corners = new Float64Array(count * 9);
  const middles = new Float64Array(count * 3);
  for (let i = 0; i < count * 3; i++) {
    const from = indices[i] * HULL_STRIDE;
    for (let axis = 0; axis < 3; axis++) {
      corners[i * 3 + axis] = vertexData[from + axis];
      middles[Math.floor(i / 3) * 3 + axis] += vertexData[from + axis] / 3;
    }
  }
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const bounds = [];
  const links = [];
  const grow = (first, end) => {
    const node = links.length / 2;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = first; i < end; i++)
      for (let corner = 0; corner < 9; corner++) {
        const value = corners[order[i] * 9 + corner];
        const axis = corner % 3;
        if (value < box[axis]) box[axis] = value;
        if (value > box[axis + 3]) box[axis + 3] = value;
      }
    bounds.push(...box);
    links.push(first, end);
    if (end - first <= LEAF_TRIANGLES) return node;
    const spans = [box[3] - box[0], box[4] - box[1], box[5] - box[2]];
    const axis = spans.indexOf(Math.max(...spans));
    order.subarray(first, end).sort((a, b) => middles[a * 3 + axis] - middles[b * 3 + axis]);
    const half = (first + end) >> 1;
    grow(first, half);
    links[node * 2] = -grow(half, end);
    links[node * 2 + 1] = 0;
    return node;
  };
  if (count > 0) grow(0, count);
  return {
    corners,
    order,
    bounds: Float64Array.from(bounds),
    links: Int32Array.from(links),
    stack: new Int32Array(128),
  };
}

function crosses(corners, at, ox, oy, oz, dx, dy, dz) {
  const ax = corners[at];
  const ay = corners[at + 1];
  const az = corners[at + 2];
  const e1x = corners[at + 3] - ax;
  const e1y = corners[at + 4] - ay;
  const e1z = corners[at + 5] - az;
  const e2x = corners[at + 6] - ax;
  const e2y = corners[at + 7] - ay;
  const e2z = corners[at + 8] - az;
  const px = dy * e2z - dz * e2y;
  const py = dz * e2x - dx * e2z;
  const pz = dx * e2y - dy * e2x;
  const facing = e1x * px + e1y * py + e1z * pz;
  if (!(facing > 0)) return false;
  const tx = ox - ax;
  const ty = oy - ay;
  const tz = oz - az;
  const u = (tx * px + ty * py + tz * pz) / facing;
  if (u < 0 || u > 1) return false;
  const qx = ty * e1z - tz * e1y;
  const qy = tz * e1x - tx * e1z;
  const qz = tx * e1y - ty * e1x;
  const v = (dx * qx + dy * qy + dz * qz) / facing;
  if (v < 0 || u + v > 1) return false;
  return (e2x * qx + e2y * qy + e2z * qz) / facing > 0;
}

function blocked(tree, ox, oy, oz, dx, dy, dz) {
  const { corners, order, bounds, links, stack } = tree;
  if (links.length === 0) return false;
  const ix = 1 / (dx || TINY);
  const iy = 1 / (dy || TINY);
  const iz = 1 / (dz || TINY);
  let top = 0;
  stack[top++] = 0;
  while (top > 0) {
    const node = stack[--top];
    const box = node * 6;
    let near = 0;
    let far = Infinity;
    let low = (bounds[box] - ox) * ix;
    let high = (bounds[box + 3] - ox) * ix;
    near = Math.max(near, Math.min(low, high));
    far = Math.min(far, Math.max(low, high));
    low = (bounds[box + 1] - oy) * iy;
    high = (bounds[box + 4] - oy) * iy;
    near = Math.max(near, Math.min(low, high));
    far = Math.min(far, Math.max(low, high));
    low = (bounds[box + 2] - oz) * iz;
    high = (bounds[box + 5] - oz) * iz;
    near = Math.max(near, Math.min(low, high));
    far = Math.min(far, Math.max(low, high));
    if (!(near <= far)) continue;
    const first = links[node * 2];
    const end = links[node * 2 + 1];
    if (end === 0) {
      stack[top++] = node + 1;
      stack[top++] = -first;
      continue;
    }
    for (let i = first; i < end; i++)
      if (crosses(corners, order[i] * 9, ox, oy, oz, dx, dy, dz)) return true;
  }
  return false;
}

function weld({ vertexData, vertices }) {
  const spots = new Map();
  const spot = new Int32Array(vertices).fill(-1);
  for (let vertex = 0; vertex < vertices; vertex++) {
    const from = vertex * HULL_STRIDE;
    const [px, py, pz, x, y, z] = vertexData.subarray(from, from + 6);
    if (!(Math.hypot(x, y, z) > 0)) continue;
    const key = `${px},${py},${pz},${x},${y},${z}`;
    if (!spots.has(key)) spots.set(key, spots.size);
    spot[vertex] = spots.get(key);
  }
  return { spot, count: spots.size };
}

function inward({ vertexData, indices }, { spot, count }) {
  const pull = new Float64Array(count * 3);
  const faces = new Uint32Array(count);
  const middle = [0, 0, 0];
  for (let i = 0; i < indices.length; i += 3) {
    for (let axis = 0; axis < 3; axis++)
      middle[axis] =
        (vertexData[indices[i] * HULL_STRIDE + axis] +
          vertexData[indices[i + 1] * HULL_STRIDE + axis] +
          vertexData[indices[i + 2] * HULL_STRIDE + axis]) /
        3;
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices[i + corner];
      const at = spot[vertex];
      if (at < 0) continue;
      const from = vertex * HULL_STRIDE;
      const away = [0, 1, 2].map((axis) => middle[axis] - vertexData[from + axis]);
      const length = Math.hypot(...away);
      if (!(length > 0)) continue;
      const normal = vertexData.subarray(from + 3, from + 6);
      const size = Math.hypot(...normal);
      const lift = (away[0] * normal[0] + away[1] * normal[1] + away[2] * normal[2]) / size;
      for (let axis = 0; axis < 3; axis++)
        pull[at * 3 + axis] += (away[axis] - (lift * normal[axis]) / size) / length;
      faces[at] += 1;
    }
  }
  for (let i = 0; i < count; i++)
    if (faces[i] > 0) for (let axis = 0; axis < 3; axis++) pull[i * 3 + axis] /= faces[i];
  return pull;
}

export function vertexOcclusion(hull, bias) {
  const { vertexData, vertices } = hull;
  const tree = triangleTree(hull);
  const sky = skyDirections();
  const welded = weld(hull);
  const pull = inward(hull, welded);
  const known = new Int16Array(welded.count).fill(-1);
  const open = new Uint8Array(vertices).fill(OPEN);
  for (let vertex = 0; vertex < vertices; vertex++) {
    const spot = welded.spot[vertex];
    if (spot < 0) continue;
    if (known[spot] >= 0) {
      open[vertex] = known[spot];
      continue;
    }
    const from = vertex * HULL_STRIDE;
    const [px, py, pz, x, y, z] = vertexData.subarray(from, from + 6);
    const length = Math.hypot(x, y, z);
    const nx = x / length;
    const ny = y / length;
    const nz = z / length;
    const sign = nz < 0 ? -1 : 1;
    const a = -1 / (sign + nz);
    const b = nx * ny * a;
    const ux = 1 + sign * nx * nx * a;
    const uy = sign * b;
    const uz = -sign * nx;
    const vx = b;
    const vy = sign + ny * ny * a;
    const vz = -ny;
    const ox = px + (nx + pull[spot * 3]) * bias;
    const oy = py + (ny + pull[spot * 3 + 1]) * bias;
    const oz = pz + (nz + pull[spot * 3 + 2]) * bias;
    let clear = 0;
    for (let ray = 0; ray < RAYS; ray++) {
      const sx = sky[ray * 3];
      const sy = sky[ray * 3 + 1];
      const sz = sky[ray * 3 + 2];
      const dx = ux * sx + vx * sy + nx * sz;
      const dy = uy * sx + vy * sy + ny * sz;
      const dz = uz * sx + vz * sy + nz * sz;
      if (!blocked(tree, ox, oy, oz, dx, dy, dz)) clear += 1;
    }
    open[vertex] = Math.round((clear / RAYS) * OPEN);
    known[spot] = open[vertex];
  }
  return open;
}

export function occlusionRows(open) {
  const high = Math.max(1, Math.ceil(open.length / OCCLUSION_WIDE));
  const bytes = new Uint8Array(OCCLUSION_WIDE * high).fill(OPEN);
  bytes.set(open);
  return { wide: OCCLUSION_WIDE, high, bytes };
}
