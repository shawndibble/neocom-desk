import { boosterTriangles, detailedMesh } from './boosters.mjs';
import {
  controllerLoops,
  decodeCurve,
  LAYER_MASK,
  NO_TURNING_PARTS,
  turningParts,
} from '../lib/hologramSpins.mjs';
import { movingParts, NO_MOVING_PARTS, rigidOf } from '../lib/hologramMoves.mjs';

const HEADER = 'CurveDataHeader_';
const STILL_SCALES = new Set(['DaIdentity', 'DaConstant32f']);
const MASK = 'TrackMask';
const NO_MOVES = { moves: NO_MOVING_PARTS };

function otherMask(data) {
  return (data?.names() ?? []).some(
    (name) => name.startsWith(MASK) && name !== LAYER_MASK && (data.get(name)?.[0] ?? 0) !== 0
  );
}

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
      let size;
      tracks.set(track.get('Name'), {
        orientation: decodeCurve(rawCurve(track.get('OrientationCurve'))),
        position: decodeCurve(rawCurve(track.get('PositionCurve'))),
        scaled: !STILL_SCALES.has(scaleFormat?.slice(HEADER.length)),
        size: () => (size ??= decodeCurve(rawCurve(track.get('ScaleShearCurve')))),
      });
    }
  }
  return { duration: animation.get('Duration')[0], tracks };
}

export function createLoopReader(open, exists) {
  const known = new Map();
  const loopsOf = async (path) => {
    const file = path.replace(/\.red$/i, '.black');
    return exists(file) ? controllerLoops(await open(file)) : null;
  };
  return async function playedLoops(paths) {
    const played = { base: null, layer: null, missing: [] };
    for (const path of paths) {
      if (!known.has(path)) known.set(path, loopsOf(path));
      const loops = await known.get(path);
      if (loops === null) played.missing.push(path);
      played.base ??= loops?.base ?? null;
      played.layer ??= loops?.layer ?? null;
    }
    return played;
  };
}

export function readSpins({ file, hull, played, mesh, shown, attached = [], lights = [] }) {
  if (!hull.isSkinned || (!played.base && !played.layer))
    return { ...NO_TURNING_PARTS, ...NO_MOVES };
  const animations = file().get('Animations') ?? [];
  const base = played.base ? readLoop(animations, played.base) : null;
  const layer = played.layer ? readLoop(animations, played.layer) : null;
  if (!base && !layer) return { ...NO_TURNING_PARTS, ...NO_MOVES };
  const bones = file()
    .get('Skeletons')[0]
    .get('Bones')
    .map((bone) => {
      const { position, orientation, scaleShear } = bone.get('Transform');
      return {
        name: bone.get('Name'),
        parent: bone.get('ParentIndex')[0],
        position,
        orientation,
        scaleShear,
        layered: (bone.get('ExtendedData')?.get(LAYER_MASK)?.[0] ?? 0) !== 0,
        masked: otherMask(bone.get('ExtendedData')),
        placed: rigidOf(bone.get('InverseWorldTransform') ?? null),
      };
    });
  const detailed = detailedMesh(file().get('Meshes'));
  const parts = {
    bones,
    bindings: detailed.get('BoneBindings').map((binding) => binding.get('BoneName')),
    vertexBindings: detailed
      .get('PrimaryVertexData')
      .get('Vertices')
      .map((vertex) => vertex.get('BoneIndices')[0]),
    engineVertices: boosterTriangles(hull, detailed).flat(),
    mesh,
    shown,
    base,
    layer,
    attached,
    lights,
  };
  return { ...turningParts(parts), moves: movingParts(parts) };
}
