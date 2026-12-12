import { stringTables } from './hologramBlack.mjs';
import { HULL_STRIDE, round4, round5, runLengths } from './hologramSkins.mjs';

const DEGREE = Math.PI / 180;

export const MAX_SPINS = 16;

export const SPIN_FIT = {
  angle: 0.25 * DEGREE,
  hold: 0.05,
  offset: 0.0001,
  stillAngle: 0.05 * DEGREE,
  stillOffset: 0.0002,
};

const SAMPLES_A_SECOND = 30;
const MIN_SAMPLES = 64;
const MAX_SAMPLES = 4096;
const MAX_UV = 15;
const SAME_VERTEX = 1e-3;

const SCALE_TABLE = [
  1.4142135, 0.70710677, 0.35355338, 0.35355338, 0.35355338, 0.17677669, 0.17677669, 0.17677669,
  -1.4142135, -0.70710677, -0.35355338, -0.35355338, -0.35355338, -0.17677669, -0.17677669,
  -0.17677669,
];
const OFFSET_TABLE = [
  -0.70710677, -0.35355338, -0.53033006, -0.17677669, 0.17677669, -0.17677669, -0.088388346, 0.0,
  0.70710677, 0.35355338, 0.53033006, 0.17677669, -0.17677669, 0.17677669, 0.088388346, -0.0,
];

const split = (flat, size) =>
  Array.from({ length: flat.length / size }, (_, i) => flat.slice(i * size, i * size + size));

function truncatedFloat(bits) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE((bits << 16) >>> 0);
  return bytes.readFloatLE(0);
}

function packedQuaternions(raw, wide) {
  const max = wide ? 32767 : 127;
  const top = max + 1;
  const shift = wide ? 15 : 7;
  const [select] = raw.ScaleOffsetTableEntries;
  const scales = [0, 1, 2, 3].map((i) => SCALE_TABLE[(select >> (i * 4)) & 15] / max);
  const offsets = [0, 1, 2, 3].map((i) => OFFSET_TABLE[(select >> (i * 4)) & 15]);
  const count = raw.KnotsControls.length / 4;
  return {
    knots: raw.KnotsControls.slice(0, count).map((value) => value / raw.OneOverKnotScale[0]),
    controls: split(raw.KnotsControls.slice(count), 3).map(([a, b, c]) => {
      const dropped = (((b & top) >> shift) << 1) | (c >> shift);
      const kept = [1, 2, 3].map((step) => (dropped + step) & 3);
      const q = [0, 0, 0, 0];
      [a, b, c].forEach((value, i) => {
        q[kept[i]] = (value & max) * scales[kept[i]] + offsets[kept[i]];
      });
      const rest = Math.sqrt(Math.max(0, 1 - q.reduce((sum, value) => sum + value * value, 0)));
      q[dropped] = a & top ? -rest : rest;
      return q;
    }),
  };
}

function scaledPositions(raw, lanes) {
  const count = raw.KnotsControls.length / (lanes + 1);
  const scale = raw.OneOverKnotScaleTrunc ? truncatedFloat(raw.OneOverKnotScaleTrunc[0]) : 1;
  const along = (values) =>
    [0, 1, 2].map(
      (axis) => values[lanes === 1 ? 0 : axis] * raw.ControlScales[axis] + raw.ControlOffsets[axis]
    );
  return {
    knots: raw.KnotsControls.slice(0, count).map((value) => value / scale),
    controls: split(raw.KnotsControls.slice(count), lanes).map(along),
  };
}

function scaledSizes(raw) {
  const count = raw.KnotsControls.length / 2;
  const scale = truncatedFloat(raw.OneOverKnotScaleTrunc[0]);
  return {
    knots: raw.KnotsControls.slice(0, count).map((value) => value / scale),
    controls: raw.KnotsControls.slice(count).map((value) => {
      const size = value * raw.ControlScale[0] + raw.ControlOffset[0];
      return [size, 0, 0, 0, size, 0, 0, 0, size];
    }),
  };
}

const DECODERS = {
  DaIdentity: () => ({ knots: [], controls: [] }),
  DaConstant32f: (raw) => ({ knots: [], controls: [raw.Controls] }),
  D3Constant32f: (raw) => ({ knots: [], controls: [raw.Controls] }),
  D4Constant32f: (raw) => ({ knots: [], controls: [raw.Controls] }),
  DaK32fC32f: (raw) => ({
    knots: raw.Knots,
    controls: split(raw.Controls, raw.Controls.length / raw.Knots.length),
  }),
  D4nK16uC15u: (raw) => packedQuaternions(raw, true),
  D4nK8uC7u: (raw) => packedQuaternions(raw, false),
  D3I1K32fC32f: (raw) => scaledPositions(raw, 1),
  D3I1K16uC16u: (raw) => scaledPositions(raw, 1),
  D3I1K8uC8u: (raw) => scaledPositions(raw, 1),
  D3K16uC16u: (raw) => scaledPositions(raw, 3),
  D3K8uC8u: (raw) => scaledPositions(raw, 3),
  D9I1K16uC16u: scaledSizes,
  D9I1K8uC8u: scaledSizes,
};

export function decodeCurve(raw) {
  const decode = DECODERS[raw.format];
  if (!decode) throw new Error(`an animation curve of format ${raw.format} cannot be read`);
  return { degree: raw.degree, ...decode(raw) };
}

export function curveValue({ degree, knots, controls }, time) {
  if (controls.length === 0) return null;
  if (knots.length === 0) return controls[0];
  const last = knots.length - 1;
  const at = Math.min(time, knots[last]);
  const after = knots.findIndex((knot) => knot > at);
  const span = after < 0 ? last : after;
  if (degree === 0) return controls[after < 0 ? last : Math.max(0, after - 1)];
  const clamp = (index) => Math.max(0, Math.min(last, index));
  const knot = (index) => knots[clamp(span - degree + index)];
  const points = [];
  for (let j = 0; j <= degree; j++) {
    const control = controls[clamp(span - degree + j)];
    const flip = j > 0 && control.length === 4 && dot(control, points[0]) < 0;
    points.push(flip ? control.map((value) => -value) : control.slice());
  }
  for (let round = 1; round <= degree; round++) {
    for (let j = degree; j >= round; j--) {
      const low = knot(j - 1);
      const high = knot(j + degree - round);
      const share = high > low ? (at - low) / (high - low) : 0;
      points[j] = points[j].map((value, i) => (1 - share) * points[j - 1][i] + share * value);
    }
  }
  return points[degree];
}

export const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const add = (a, b) => a.map((value, i) => value + b[i]);
export const subtract = (a, b) => a.map((value, i) => value - b[i]);
export const scale = (a, by) => a.map((value) => value * by);
export const multiply = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const conjugate = ([x, y, z, w]) => [-x, -y, -z, w];
export const unit = (values) => {
  const length = Math.hypot(...values) || 1;
  return values.map((value) => value / length);
};
export function rotate(q, v) {
  const u = [q[0], q[1], q[2]];
  const first = add(cross(u, v), scale(v, q[3]));
  return add(v, scale(cross(u, first), 2));
}
export const angleBetween = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(dot(a, b))));
export const about = (axis, angle) => [...scale(axis, Math.sin(angle / 2)), Math.cos(angle / 2)];

export const IDENTITY = { rotation: [0, 0, 0, 1], position: [0, 0, 0] };
export const placedSize = (placing) => placing.size ?? 1;
export const compose = (outer, inner) => {
  const size = placedSize(outer);
  const arm = size === 1 ? inner.position : scale(inner.position, size);
  return {
    rotation: unit(multiply(outer.rotation, inner.rotation)),
    position: add(rotate(outer.rotation, arm), outer.position),
    size: size * placedSize(inner),
  };
};
export const inverse = (placing) => {
  const size = placedSize(placing);
  const back = conjugate(placing.rotation);
  return {
    rotation: back,
    position: scale(rotate(back, placing.position), -1 / size),
    size: 1 / size,
  };
};

const EVEN_SIZE = 0.001;
const SAME_SIZE = 0.000001;

export function sizeOf(nine, name) {
  if (!nine) return 1;
  const size = (nine[0] + nine[4] + nine[8]) / 3;
  const even = nine.every(
    (value, i) => Math.abs(value - (i % 4 === 0 ? size : 0)) <= EVEN_SIZE * Math.abs(size)
  );
  if (!even || size <= 0) throw new Error(`the bone ${name} is stretched unevenly`);
  return Math.abs(size - 1) < SAME_SIZE ? 1 : size;
}

export function isStill(samples, near, size) {
  const moved = (sample) => subtract(add(rotate(sample.rotation, near), sample.position), near);
  return samples.every(
    (sample) =>
      angleBetween(sample.rotation, IDENTITY.rotation) <= SPIN_FIT.stillAngle &&
      Math.hypot(...moved(sample)) <= SPIN_FIT.stillOffset * size
  );
}

export function fitSpin(samples, near, size) {
  const steps = samples.slice(1).map((sample, i) => {
    let step = multiply(sample.rotation, conjugate(samples[i].rotation));
    if (step[3] < 0) step = step.map((value) => -value);
    const sine = Math.hypot(step[0], step[1], step[2]);
    return { angle: 2 * Math.atan2(sine, step[3]), axis: unit(step.slice(0, 3)) };
  });
  const sum = steps.reduce((total, step) => add(total, scale(step.axis, step.angle)), [0, 0, 0]);
  if (Math.hypot(...sum) < SPIN_FIT.angle) return null;
  const axis = unit(sum);
  const angles = [0];
  for (const step of steps)
    angles.push(angles.at(-1) + step.angle * Math.sign(dot(step.axis, axis)));
  const span = samples.at(-1).time - samples[0].time;
  const rate = angles.at(-1) / span;
  let widest = 0;
  angles.forEach((angle, i) => {
    if (Math.abs(Math.sin(angle / 2)) > Math.abs(Math.sin(angles[widest] / 2))) widest = i;
  });
  const flat = subtract(samples[widest].position, scale(axis, dot(axis, samples[widest].position)));
  const across = scale(add(flat, scale(cross(axis, flat), 1 / Math.tan(angles[widest] / 2))), 0.5);
  const pivot = add(across, scale(axis, dot(axis, near)));
  const slack = Math.max(SPIN_FIT.angle, Math.abs(rate) * SPIN_FIT.hold);
  const turns = angles.at(-1) / (2 * Math.PI);
  const whole = Math.round(turns);
  if (whole === 0 || Math.abs(turns - whole) * 2 * Math.PI > slack) return null;
  const fits = samples.every((sample) => {
    const turn = about(axis, rate * (sample.time - samples[0].time));
    const drift = subtract(add(rotate(sample.rotation, pivot), sample.position), pivot);
    return (
      angleBetween(sample.rotation, turn) <= slack && Math.hypot(...drift) <= SPIN_FIT.offset * size
    );
  });
  return fits ? { pivot, axis, rate } : null;
}

const isCurved = (curve) => curve.knots.length > 0;

const PLAY_ACTION = 'Tr2ActionPlayMeshAnimation';
const BASE_LOOP = 'NormalLoop';
const LAYER_LOOP = 'Layer1Loop';
export const LAYER_MASK = 'TrackMaskLayer1';
export const STANCE_MASK = 'TrackMaskStance';
const STANCE_NAMES = { defense: 'Defensive', propulsion: 'Speed', sharpshooter: 'Sniper' };
const STANCE_KINDS = Object.keys(STANCE_NAMES);

export const STANCE_CLIPS = [
  ...STANCE_KINDS.map((kind) => ({ key: kind, name: `${STANCE_NAMES[kind]}ModeLoop` })),
  ...STANCE_KINDS.flatMap((from) =>
    STANCE_KINDS.filter((to) => to !== from).map((to) => ({
      key: `${from}>${to}`,
      name: `${STANCE_NAMES[from]}2${STANCE_NAMES[to]}`,
    }))
  ),
];

export function controllerLoops(bytes) {
  const strings = new Set(stringTables(bytes).strings);
  const plays = strings.has(PLAY_ACTION);
  return {
    base: plays && strings.has(BASE_LOOP) ? BASE_LOOP : null,
    layer: plays && strings.has(LAYER_LOOP) && strings.has(LAYER_MASK) ? LAYER_LOOP : null,
    stance:
      plays && strings.has(STANCE_MASK) && STANCE_CLIPS.every(({ name }) => strings.has(name)),
  };
}

export const STILL = { still: true };

export function skeletonPoses({ bones, base, layer, stance, masks = false, sized = false }) {
  bones.forEach((bone, index) => {
    if (bone.parent >= index || bone.parent < -1)
      throw new Error(`the bone ${bone.name} comes before the bone that carries it`);
  });
  const loopOf = (bone) => {
    if (bone.stanced && stance) return stance;
    return bone.layered && layer?.tracks.has(bone.name) ? layer : base;
  };
  const trackOf = (bone) =>
    masks && (bone.masked || (bone.stanced && !stance))
      ? undefined
      : loopOf(bone)?.tracks.get(bone.name);
  const bound = (bone) => ({
    rotation: bone.orientation,
    position: bone.position,
    size: sized ? sizeOf(bone.scaleShear, bone.name) : 1,
  });
  const local = (bone, time) => {
    const track = trackOf(bone);
    if (!track) return bound(bone);
    return {
      rotation: unit(curveValue(track.orientation, time) ?? IDENTITY.rotation),
      position: curveValue(track.position, time) ?? IDENTITY.position,
      size: sized && track.size ? sizeOf(curveValue(track.size(), time), bone.name) : 1,
    };
  };
  const chainOf = (index) => {
    const chain = [];
    for (let i = index; i >= 0; i = bones[i].parent) chain.push(bones[i]);
    return chain;
  };
  const world = (chain, pose) =>
    chain.reduceRight((outer, bone) => compose(outer, pose(bone)), IDENTITY);
  return {
    chainOf,
    trackOf,
    bind: (chain) => world(chain, bound),
    posed: (chain, time) => world(chain, (link) => local(link, time)),
    scaled: (chain) => chain.some((link) => trackOf(link)?.scaled),
    lengths: (chain) => [
      ...new Set(
        chain
          .filter((link) => {
            const track = trackOf(link);
            if (!track) return false;
            const resized = sized && track.size !== undefined && isCurved(track.size());
            return isCurved(track.orientation) || isCurved(track.position) || resized;
          })
          .map((link) => loopOf(link).duration)
      ),
    ],
  };
}

const sampleCount = (duration) =>
  Math.max(MIN_SAMPLES, Math.min(MAX_SAMPLES, Math.ceil(duration * SAMPLES_A_SECOND)));

export function loopSamples(poses, chain, duration) {
  const bind = poses.bind(chain);
  const count = sampleCount(duration);
  const start = inverse(poses.posed(chain, 0));
  const unbind = inverse(bind);
  return Array.from({ length: count + 1 }, (_, i) => {
    const time = (duration * i) / count;
    return { time, ...compose(bind, compose(start, compose(poses.posed(chain, time), unbind))) };
  });
}

export function heldBones(bones, attached, isStillBone) {
  const carrying = new Set();
  for (const bone of attached) for (let i = bone; i >= 0; i = bones[i].parent) carrying.add(i);
  return (index) => {
    for (let i = index; i >= 0; i = bones[i].parent)
      if (carrying.has(i) && !isStillBone(i)) return true;
    return false;
  };
}

export function hullMotions({ bones, drawn, attached = [], lights = [], measure, heldAt }) {
  const motions = new Map();
  const motionOf = (index) => {
    if (!motions.has(index)) motions.set(index, measure(index));
    return motions.get(index);
  };
  const values = bones.map(() => null);
  for (const index of drawn) {
    const { value, refused } = motionOf(index);
    if (refused) return { values, refused, holding: [], follows: [] };
    if (value) values[index] = value;
  }
  const isHeld = heldBones(bones, attached, (index) => motionOf(index).still === true);
  const holding = [];
  for (let index = 0; index < values.length; index++) {
    if (values[index] === null || !isHeld(index)) continue;
    values[index] = heldAt(motionOf(index));
    holding.push(index);
  }
  const follows = lights.map((index) => {
    if (index === null || index < 0 || index >= bones.length) return null;
    return isHeld(index) ? heldAt(motionOf(index)) : (motionOf(index).value ?? null);
  });
  return { values, refused: null, holding, follows };
}

export function hullSpins({ bones, base, layer, drawn, size, attached = [], lights = [] }) {
  const poses = skeletonPoses({ bones, base, layer });
  const measure = (index) => {
    const bone = bones[index];
    const chain = poses.chainOf(index);
    if (poses.scaled(chain)) return { refused: `${bone.name} changes size` };
    const lengths = poses.lengths(chain);
    if (lengths.length === 0) return STILL;
    if (lengths.length > 1) return { refused: `${bone.name} follows loops of two lengths` };
    const [duration] = lengths;
    const bind = poses.bind(chain);
    const samples = loopSamples(poses, chain, duration);
    if (isStill(samples, bind.position, size)) return STILL;
    const spin = fitSpin(samples, bind.position, size);
    return spin === null ? { refused: `${bone.name} slides or turns unevenly` } : { value: spin };
  };
  const { values, refused, holding, follows } = hullMotions({
    bones,
    drawn,
    attached,
    lights,
    measure,
    heldAt: () => null,
  });
  return { spins: values, refused, held: holding.length, follows };
}

function settleShared(bones, doubts, indices) {
  const votes = new Map(doubts.map(([vertex]) => [vertex, new Map()]));
  for (let first = 0; first < indices.length; first += 3) {
    const corners = [indices[first], indices[first + 1], indices[first + 2]];
    for (const corner of corners) {
      const tally = votes.get(corner);
      if (!tally) continue;
      for (const other of corners)
        if (!votes.has(other)) tally.set(bones[other], (tally.get(bones[other]) ?? 0) + 1);
    }
  }
  let settled = 0;
  let shared = 0;
  for (const [vertex, candidates] of doubts) {
    const counts = candidates.map((bone) => votes.get(vertex).get(bone) ?? 0);
    const most = Math.max(...counts);
    if (most === 0) continue;
    bones[vertex] = candidates[counts.indexOf(most)];
    settled += 1;
    if (counts.filter((count) => count > 0).length > 1) shared += 1;
  }
  return { settled, shared };
}

export function vertexBones(
  source,
  { origin, step, vertices, vertexData, indices },
  settle = false
) {
  const keyOf = (position) =>
    position.map((value, axis) => Math.round((value - origin[axis]) / step)).join(',');
  const places = new Map();
  for (const vertex of source) {
    const key = keyOf(vertex.position);
    if (!places.has(key)) places.set(key, []);
    places.get(key).push(vertex);
  }
  const bones = new Uint8Array(vertices);
  const doubts = [];
  let missing = 0;
  for (let i = 0; i < vertices; i++) {
    const row = Array.from(vertexData.subarray(i * HULL_STRIDE, (i + 1) * HULL_STRIDE));
    const candidates = places.get(keyOf(row.slice(0, 3)));
    if (!candidates) {
      missing += 1;
      continue;
    }
    const nearest = new Map();
    for (const { normal, uv, bone } of candidates) {
      const rest = [...normal, ...uv.map((value) => Math.max(-MAX_UV, Math.min(MAX_UV, value)))];
      const distance = rest.reduce((sum, value, j) => sum + (value - row[3 + j]) ** 2, 0);
      nearest.set(bone, Math.min(nearest.get(bone) ?? Infinity, distance));
    }
    const ranked = [...nearest].sort((a, b) => a[1] - b[1]);
    bones[i] = ranked[0][0];
    if (ranked.length > 1 && ranked[1][1] - ranked[0][1] < SAME_VERTEX)
      doubts.push([
        i,
        ranked.filter(([, apart]) => apart - ranked[0][1] < SAME_VERTEX).map(([bone]) => bone),
      ]);
  }
  const { settled, shared } =
    settle && indices ? settleShared(bones, doubts, indices) : { settled: 0, shared: 0 };
  return { bones, unclear: doubts.length - settled, missing, shared };
}

export const round6 = (value) => Math.round(value * 1000000) / 1000000 || 0;

const spinRow = (spin) =>
  spin && [...spin.pivot.map(round4), ...spin.axis.map(round5), round6(spin.rate)];

export const spinEntry = (spins, source, shown, follows = []) =>
  partEntry(spins.map(spinRow), source, shown, follows.map(spinRow));

export function partEntry(boneRows, source, shown, followRows = [], settle = false) {
  const rows = [];
  const numberOf = new Map();
  const number = (row) => {
    if (!row) return 0;
    const key = JSON.stringify(row);
    if (!numberOf.has(key)) {
      rows.push(row);
      numberOf.set(key, rows.length);
    }
    return numberOf.get(key);
  };
  const numbered = boneRows.map(number);
  const followed = followRows.map(number);
  const found = vertexBones(
    source.map((vertex) => ({ ...vertex, bone: numbered[vertex.bone] })),
    shown,
    settle
  );
  const used = [...new Set([...found.bones, ...followed])]
    .filter((bone) => bone > 0)
    .sort((a, b) => a - b);
  const renumbered = new Map(used.map((bone, i) => [bone, i + 1]));
  const listed = (bone) => renumbered.get(bone) ?? 0;
  return {
    numbers: [...numbered, ...followed].map(listed),
    unclear: found.unclear,
    missing: found.missing,
    shared: found.shared,
    entry:
      used.length === 0
        ? null
        : {
            bones: used.map((bone) => rows[bone - 1]),
            vertices: runLengths(found.bones.map((bone) => renumbered.get(bone) ?? 0)),
            ...(followed.some((bone) => bone > 0)
              ? { lights: runLengths(followed.map((bone) => renumbered.get(bone) ?? 0)) }
              : {}),
          },
  };
}

export const NO_TURNING_PARTS = Object.freeze({
  entry: null,
  refused: null,
  problem: null,
  held: 0,
});

export function boundParts({
  bones,
  bindings,
  vertexBindings,
  engineVertices = [],
  mesh,
  attached = [],
  lights = [],
  riders = [],
}) {
  const bound = bindings.map((name) => bones.findIndex((bone) => bone.name === name));
  const boneOfBinding = (index) => (index === null ? null : (bound[index] ?? null));
  const boneOf = vertexBindings.map((binding) => bound[binding]);
  if (
    boneOf.length !== mesh.vertices.length ||
    boneOf.some((bone) => bone === undefined || bone < 0)
  )
    return null;
  const drawn = new Set();
  for (const triangles of mesh.parts.values())
    for (const triangle of triangles) for (const vertex of triangle) drawn.add(boneOf[vertex]);
  const carrying = new Set(attached.map((index) => bound[index] ?? -1));
  for (const vertex of engineVertices) carrying.add(boneOf[vertex]);
  return {
    drawn,
    attached: [...carrying],
    lights: lights.map(boneOfBinding),
    riders: riders.map(boneOfBinding),
    source: mesh.vertices.map((vertex, i) => ({ ...vertex, bone: boneOf[i] })),
  };
}

export function listedParts(parts, bound, values, follows, row, limits, settle = false) {
  const { entry, numbers, unclear, missing, shared } = partEntry(
    values.map(row),
    bound.source,
    parts.shown(),
    follows.map(row),
    settle
  );
  const problem = [
    missing > 0 && `${missing} shown vertices are not in its mesh`,
    unclear > 0 && `${unclear} vertices sit on two bones`,
    ...(entry ? limits(entry) : []),
  ].find(Boolean);
  return { entry, numbers, problem: problem || null, shared };
}

export function turningParts(parts) {
  const { bones, mesh, base, layer } = parts;
  const bound = boundParts(parts);
  if (bound === null)
    return { ...NO_TURNING_PARTS, problem: 'its vertices name bones its skeleton does not have' };
  const { spins, refused, held, follows } = hullSpins({
    bones,
    base,
    layer,
    drawn: bound.drawn,
    size: mesh.size,
    attached: bound.attached,
    lights: bound.lights,
  });
  if (refused) return { ...NO_TURNING_PARTS, refused };
  if ([...spins, ...follows].every((spin) => spin === null)) return { ...NO_TURNING_PARTS, held };
  const { entry, problem } = listedParts(parts, bound, spins, follows, spinRow, (found) => [
    found.bones.length > MAX_SPINS && `${found.bones.length} turning bones, more than ${MAX_SPINS}`,
  ]);
  return problem ? { ...NO_TURNING_PARTS, problem, held } : { ...NO_TURNING_PARTS, entry, held };
}
