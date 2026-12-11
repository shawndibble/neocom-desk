import { boosterTriangles, detailedMesh } from './boosters.mjs';
import { readControllers } from './blackLights.mjs';
import {
  controllerLoops,
  decodeCurve,
  hullSpins,
  LAYER_MASK,
  spinEntry,
} from '../lib/hologramSpins.mjs';

export const MAX_SPINS = 16;

const HEADER = 'CurveDataHeader_';
const STILL_SCALES = new Set(['DaIdentity', 'DaConstant32f']);

const plain = (value) =>
  typeof value[0] === 'number' ? value : value.map((item) => item.get(item.names()[0])[0]);

function rawCurve(curve) {
  const data = curve.get('CurveData');
  if (!data) throw new Error('an animation curve has no data');
  const header = data.names().find((name) => name.startsWith(HEADER));
  const raw = { format: header.slice(HEADER.length), degree: data.get(header).get('Degree')[0] };
  for (const name of data.names()) if (name !== header) raw[name] = plain(data.get(name));
  return raw;
}

function readLoop(animations, name) {
  const animation = animations.find((candidate) => candidate.get('Name') === name);
  if (!animation) return null;
  const tracks = new Map();
  for (const group of animation.get('TrackGroups')) {
    for (const track of group.get('TransformTracks')) {
      const scale = track.get('ScaleShearCurve').get('CurveData');
      const scaleFormat = scale?.names().find((member) => member.startsWith(HEADER));
      tracks.set(track.get('Name'), {
        orientation: decodeCurve(rawCurve(track.get('OrientationCurve'))),
        position: decodeCurve(rawCurve(track.get('PositionCurve'))),
        scaled: !STILL_SCALES.has(scaleFormat?.slice(HEADER.length)),
      });
    }
  }
  return { duration: animation.get('Duration')[0], tracks };
}

export function createLoopReader(open, exists) {
  const known = new Map();
  const loopsOf = async (path) => {
    const file = path.replace(/\.red$/i, '.black');
    return exists(file) ? controllerLoops(await open(file)) : { base: null, layer: null };
  };
  return async function playedLoops(hullBytes) {
    const played = { base: null, layer: null };
    for (const path of readControllers(hullBytes)) {
      if (!known.has(path)) known.set(path, loopsOf(path));
      const { base, layer } = await known.get(path);
      played.base ??= base;
      played.layer ??= layer;
    }
    return played;
  };
}

export function readSpins({
  readGr2,
  hull,
  played,
  geometry,
  mesh,
  show,
  attached = [],
  lights = [],
}) {
  if (!hull.isSkinned || (!played.base && !played.layer)) return {};
  const file = readGr2(geometry);
  const animations = file.get('Animations') ?? [];
  const base = played.base ? readLoop(animations, played.base) : null;
  const layer = played.layer ? readLoop(animations, played.layer) : null;
  if (!base && !layer) return {};
  const bones = file
    .get('Skeletons')[0]
    .get('Bones')
    .map((bone) => {
      const { position, orientation } = bone.get('Transform');
      return {
        name: bone.get('Name'),
        parent: bone.get('ParentIndex')[0],
        position,
        orientation,
        layered: (bone.get('ExtendedData')?.get(LAYER_MASK)?.[0] ?? 0) !== 0,
      };
    });
  const detailed = detailedMesh(file.get('Meshes'));
  const bound = detailed
    .get('BoneBindings')
    .map((binding) => bones.findIndex((bone) => bone.name === binding.get('BoneName')));
  const boneOf = detailed
    .get('PrimaryVertexData')
    .get('Vertices')
    .map((vertex) => bound[vertex.get('BoneIndices')[0]]);
  if (
    boneOf.length !== mesh.vertices.length ||
    boneOf.some((bone) => bone === undefined || bone < 0)
  )
    return { problem: 'its vertices name bones its skeleton does not have' };
  const drawn = new Set();
  for (const triangles of mesh.parts.values())
    for (const triangle of triangles) for (const vertex of triangle) drawn.add(boneOf[vertex]);
  const carrying = new Set(attached.map((index) => bound[index] ?? -1));
  for (const triangle of boosterTriangles(hull, detailed))
    for (const vertex of triangle) carrying.add(boneOf[vertex]);
  const { spins, refused, held, follows } = hullSpins({
    bones,
    base,
    layer,
    drawn,
    size: mesh.size,
    attached: [...carrying],
    lights: lights.map((index) => (index === null ? null : (bound[index] ?? null))),
  });
  if (refused) return { refused };
  if ([...spins, ...follows].every((spin) => spin === null)) return { held };
  const { entry, unclear, missing } = spinEntry(
    spins,
    mesh.vertices.map((vertex, i) => ({ ...vertex, bone: boneOf[i] })),
    show(),
    follows
  );
  if (!entry) return { held };
  if (missing > 0) return { problem: `${missing} shown vertices are not in its mesh` };
  if (unclear > 0) return { problem: `${unclear} vertices sit on two bones` };
  if (entry.bones.length > MAX_SPINS)
    return { problem: `${entry.bones.length} turning bones, more than ${MAX_SPINS}` };
  return { entry, held };
}
