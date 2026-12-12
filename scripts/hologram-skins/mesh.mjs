import { detailedMesh, groupsOf, hullFrame, indicesOf } from './boosters.mjs';

export function readAreas(hull) {
  return [...(hull.opaqueAreas ?? []), ...(hull.transparentAreas ?? [])].map(
    ({ index = 0, count = 1, textures }) => {
      const normalMap = textures?.find(({ name }) => name === 'NormalMap')?.resFilePath;
      if (normalMap === undefined) throw new Error('A part has no normal map');
      return { index, count, normalMap };
    }
  );
}

export function readMesh(file, hull) {
  const mesh = detailedMesh(file.get('Meshes'));
  const indices = indicesOf(mesh);
  const areas = readAreas(hull);
  const parts = new Map();
  groupsOf(mesh).forEach(({ first, length }, i) => {
    const area = areas.findLast(({ index, count }) => i >= index && i < index + count);
    if (area === undefined) return;
    const name = area.normalMap.toLowerCase();
    const part = parts.get(name) ?? [];
    for (let t = first; t < first + length; t++)
      part.push([indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]]);
    parts.set(name, part);
  });
  const { centre, size } = hullFrame(hull);
  return {
    centre,
    size,
    vertices: mesh
      .get('PrimaryVertexData')
      .get('Vertices')
      .map((vertex) => ({
        position: vertex.get('Position'),
        normal: vertex.get('Normal') ?? unpackNormal(vertex.get('Tangent')),
        uv: vertex.get('TextureCoordinates0'),
      })),
    parts,
  };
}

export function unpackNormal(packed) {
  const angles = packed.map((value) => (value * 2 - 1) * Math.PI);
  const [ax, ay, az] = direction(angles[0], angles[1]);
  const [bx, by, bz] = direction(angles[2], angles[3]);
  const side = Math.min(angles[1], angles[3]) < 0 ? -1 : 1;
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx].map((value) => value * side);
}

function direction(around, down) {
  const out = Math.abs(Math.sin(down));
  return [Math.cos(around) * out, Math.sin(around) * out, Math.cos(down)];
}
