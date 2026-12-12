import { boosterEngines, findEngines } from '../lib/hologramSkins.mjs';

const MAX_TRIANGLES = 160_000;

const number = (struct, name) => struct.get(name)[0];

export function groupsOf(mesh) {
  return mesh
    .get('PrimaryTopology')
    .get('Groups')
    .map((group) => ({ first: number(group, 'TriFirst'), length: number(group, 'TriCount') }));
}

export function indicesOf(mesh) {
  const topology = mesh.get('PrimaryTopology');
  return [
    ...topology.get('Indices').map((index) => number(index, 'Int32')),
    ...topology.get('Indices16').map((index) => number(index, 'Int16') & 0xffff),
  ];
}

export function detailedMesh(meshes) {
  const triangleCount = (mesh) => groupsOf(mesh).reduce((sum, { length }) => sum + length, 0);
  return meshes.find((detailed) => triangleCount(detailed) <= MAX_TRIANGLES) ?? meshes.at(-1);
}

export function hullFrame(hull) {
  return {
    centre: hull.shapeEllipsoidCenter ?? hull.boundingSphere.slice(0, 3),
    size: hull.shapeEllipsoidRadius
      ? hull.shapeEllipsoidRadius.reduce((a, b) => a + b) / 3
      : hull.boundingSphere[3],
  };
}

function boosterAreas(hull) {
  const areas = [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])];
  return areas.filter((area) => area.name === 'area_booster');
}

export function boosterTriangles(hull, mesh) {
  const boosters = boosterAreas(hull);
  if (boosters.length === 0) return [];
  const groups = groupsOf(mesh);
  const indices = indicesOf(mesh);
  const triangles = [];
  for (const { index = 0, count = 1 } of boosters) {
    for (const { first, length } of groups.slice(index, index + count)) {
      for (let t = first; t < first + length; t++) {
        triangles.push([indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]);
      }
    }
  }
  return triangles;
}

export function readEngines(file, hull, sof) {
  const { centre, size } = hullFrame(hull);
  const placed = boosterEngines(sof?.booster?.items, centre, size);
  if (placed.length > 0) return placed;
  if (boosterAreas(hull).length === 0) return [];
  const mesh = detailedMesh(file().get('Meshes'));
  const triangles = boosterTriangles(hull, mesh);
  if (triangles.length === 0) return [];
  const vertices = mesh
    .get('PrimaryVertexData')
    .get('Vertices')
    .map((vertex) => vertex.get('Position'));
  const round = (value) => Math.round(value * 10000) / 10000;
  return findEngines(vertices, triangles).map(({ position, radius }) => [
    ...position.map((value, axis) => round((value - centre[axis]) / size)),
    round(radius / size),
  ]);
}
