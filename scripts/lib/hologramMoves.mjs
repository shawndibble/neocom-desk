import { HULL_STRIDE, round4 } from './hologramSkins.mjs';
import {
  about,
  add,
  angleBetween,
  boundParts,
  compose,
  cross,
  dot,
  fitSpin,
  hullMotions,
  IDENTITY,
  inverse,
  isStill,
  listedParts,
  loopSamples,
  rotate,
  round6,
  scale,
  skeletonPoses,
  STILL,
  subtract,
  unit,
} from './hologramSpins.mjs';

const DEGREE = Math.PI / 180;

export const MAX_MOVES = 48;
export const MAX_KEYS = 1024;

export const MOVE_FIT = {
  angle: 0.25 * DEGREE,
  offset: 0.0005,
  arc: 150 * DEGREE,
  boundAngle: 0.1 * DEGREE,
  boundOffset: 0.001,
  boundScale: 0.001,
};

const TURN_SCALE = 30000;
const SHIFT_STEPS = 100000;
const STRAIGHT = 0.9999995;

export function rigidOf(matrix) {
  if (!matrix || matrix.length !== 16) return null;
  const column = (j) => [matrix[j * 4], matrix[j * 4 + 1], matrix[j * 4 + 2]];
  const [x, y, z] = [column(0), column(1), column(2)];
  const handed = dot(x, cross(y, z));
  const plain = [x, y, z].every((axis) => Math.abs(Math.hypot(...axis) - 1) <= MOVE_FIT.boundScale);
  if (!plain || handed < 0) return null;
  const trace = x[0] + y[1] + z[2];
  let rotation;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    rotation = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  } else if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    rotation = [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
  } else if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    rotation = [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
  } else {
    const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
    rotation = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
  }
  return { rotation: unit(rotation), position: [matrix[12], matrix[13], matrix[14]] };
}

export function isBound(bind, placed, size) {
  if (!placed) return false;
  const left = compose(bind, placed);
  return (
    angleBetween(left.rotation, IDENTITY.rotation) <= MOVE_FIT.boundAngle &&
    Math.hypot(...left.position) <= MOVE_FIT.boundOffset * size
  );
}

export function slerp(from, to, share) {
  const cosine = dot(from, to);
  const sign = cosine < 0 ? -1 : 1;
  const near = Math.min(1, Math.abs(cosine));
  if (near > STRAIGHT) return unit(from.map((value, i) => value + (sign * to[i] - value) * share));
  const angle = Math.acos(near);
  const start = Math.sin((1 - share) * angle) / Math.sin(angle);
  const end = (sign * Math.sin(share * angle)) / Math.sin(angle);
  return from.map((value, i) => value * start + to[i] * end);
}

const lerp = (from, to, share) => add(from, scale(subtract(to, from), share));
const distance = (a, b) => Math.hypot(...subtract(a, b));

export function keysOf(values, between, apart, slack, reach = Infinity) {
  const last = values.length - 1;
  const fits = (from, to) => {
    if (apart(values[from], values[to]) > reach) return false;
    for (let i = from + 1; i < to; i++) {
      const guess = between(values[from], values[to], (i - from) / (to - from));
      if (apart(guess, values[i]) > slack) return false;
    }
    return true;
  };
  if (values.every((value) => apart(values[0], value) <= slack)) return [0];
  const keys = [0];
  while (keys.at(-1) < last) {
    let to = keys.at(-1) + 1;
    while (to < last && fits(keys.at(-1), to + 1)) to += 1;
    keys.push(to);
  }
  return keys;
}

const shiftOf = (placing, pivot) =>
  subtract(add(rotate(placing.rotation, pivot), placing.position), pivot);

export function keyedTrack(placings, pivot, duration, size) {
  const turns = placings.map((placing) => placing.rotation);
  const shifts = placings.map((placing) => shiftOf(placing, pivot));
  const turnKeys = keysOf(turns, slerp, angleBetween, MOVE_FIT.angle, MOVE_FIT.arc);
  const shiftKeys = keysOf(shifts, lerp, distance, MOVE_FIT.offset * size);
  const looped = turnKeys.length > 1 || shiftKeys.length > 1;
  return {
    pivot,
    duration: looped ? duration : 0,
    steps: looped ? placings.length - 1 : 0,
    turn: turnKeys.map((i) => [i, turns[i]]),
    shift: shiftKeys.map((i) => [i, shifts[i]]),
  };
}

const turnedAbout = ({ pivot, axis, rate }, seconds) => {
  const rotation = about(axis, rate * seconds);
  return { rotation, position: subtract(pivot, rotate(rotation, pivot)) };
};

const seamOf = (samples, near, size) => {
  const [first, last] = [samples[0], samples.at(-1)];
  const place = (sample) => add(rotate(sample.rotation, near), sample.position);
  return (
    angleBetween(first.rotation, last.rotation) > MOVE_FIT.angle ||
    distance(place(first), place(last)) > MOVE_FIT.offset * size
  );
};

export function hullMoves({ bones, base, layer, drawn, size, attached = [], lights = [] }) {
  const poses = skeletonPoses({ bones, base, layer, masks: true });
  const measure = (index) => {
    const bone = bones[index];
    const chain = poses.chainOf(index);
    if (poses.scaled(chain)) return { refused: `${bone.name} changes size` };
    const lengths = poses.lengths(chain);
    if (lengths.length > 1) return { refused: `${bone.name} follows loops of two lengths` };
    const bind = poses.bind(chain);
    if (!isBound(bind, bone.placed, size))
      return { refused: `${bone.name} is not bound where its skeleton puts it` };
    const first = compose(poses.posed(chain, 0), inverse(bind));
    const rest = isStill([first], bind.position, size)
      ? null
      : { ...keyedTrack([first], IDENTITY.position, 0, size), plain: false, seam: false };
    const samples = lengths.length === 0 ? [] : loopSamples(poses, chain, lengths[0]);
    if (isStill(samples, bind.position, size))
      return rest ? { still: true, value: rest, rest } : STILL;
    const spin = fitSpin(samples, bind.position, size);
    const moved = spin
      ? samples.map((sample) => turnedAbout(spin, sample.time - samples[0].time))
      : samples;
    return {
      rest,
      value: {
        ...keyedTrack(
          moved.map((sample) => compose(first, sample)),
          spin ? spin.pivot : bind.position,
          lengths[0],
          size
        ),
        plain: spin !== null && rest === null,
        seam: spin === null && seamOf(samples, bind.position, size) ? bone.name : false,
      },
    };
  };
  const { values, refused, held, follows } = hullMotions({
    bones,
    drawn,
    attached,
    lights,
    measure,
    heldAt: (motion) => motion.rest ?? null,
  });
  const used = [...values, ...follows].filter((track) => track !== null);
  return {
    tracks: values,
    refused,
    held,
    follows,
    plain: used.every((track) => track.plain),
    seams: [...new Set(used.map((track) => track.seam).filter(Boolean))],
  };
}

export function moveRow(track, unit) {
  if (!track) return null;
  const whole = (value) => Math.round(value) || 0;
  const turned = ([step, rotation]) => {
    const sign = rotation[3] < 0 ? -1 : 1;
    return [step, ...rotation.map((value) => whole(sign * value * TURN_SCALE))];
  };
  return [
    ...track.pivot.map(round4),
    round6(track.duration),
    track.steps,
    track.turn.length,
    ...track.turn.flatMap(turned),
    ...track.shift.flatMap(([step, shift]) => [step, ...shift.map((value) => whole(value / unit))]),
  ];
}

const ROW_HEAD = 6;
const TURN_KEY = 5;
const SHIFT_KEY = 4;
const keyCount = (row) => row[5] + (row.length - ROW_HEAD - row[5] * TURN_KEY) / SHIFT_KEY;

export const moveUnit = (size) => Number((size / SHIFT_STEPS).toPrecision(4));

function restPlacing(row, shiftUnit) {
  const shiftsFrom = ROW_HEAD + row[5] * TURN_KEY;
  return {
    pivot: row.slice(0, 3),
    rotation: unit(row.slice(ROW_HEAD + 1, ROW_HEAD + TURN_KEY)),
    shift: [1, 2, 3].map((field) => (row[shiftsFrom + field] ?? 0) * shiftUnit),
  };
}

export function restPlaced(entry, vertexData) {
  if (!entry) return vertexData;
  const count = vertexData.length / HULL_STRIDE;
  const placings = entry.bones.map((row) => restPlacing(row, entry.unit));
  const placed = new Float32Array(vertexData);
  let vertex = 0;
  for (let run = 0; run < entry.vertices.length; run += 2) {
    const placing = placings[entry.vertices[run] - 1];
    const end = vertex + entry.vertices[run + 1];
    if (end > count || (entry.vertices[run] > 0 && !placing)) return vertexData;
    for (; placing && vertex < end; vertex++) {
      const from = vertex * HULL_STRIDE;
      const arm = subtract([...vertexData.subarray(from, from + 3)], placing.pivot);
      placed.set(add(add(rotate(placing.rotation, arm), placing.pivot), placing.shift), from);
      placed.set(rotate(placing.rotation, [...vertexData.subarray(from + 3, from + 6)]), from + 3);
    }
    vertex = end;
  }
  return vertex === count ? placed : vertexData;
}

export const NO_MOVING_PARTS = Object.freeze({
  entry: null,
  refused: null,
  problem: null,
  seams: null,
  held: 0,
  looped: 0,
});

function readMoves(parts) {
  const { bones, mesh, base, layer } = parts;
  const bound = boundParts(parts);
  if (bound === null) return NO_MOVING_PARTS;
  const { tracks, refused, held, follows, plain, seams } = hullMoves({
    bones,
    base,
    layer,
    drawn: bound.drawn,
    size: mesh.size,
    attached: bound.attached,
    lights: bound.lights,
  });
  if (refused) return { ...NO_MOVING_PARTS, refused };
  if (plain) return { ...NO_MOVING_PARTS, held };
  const unit = moveUnit(mesh.size);
  const { entry, problem } = listedParts(
    parts,
    bound,
    tracks,
    follows,
    (track) => moveRow(track, unit),
    (found) => {
      const keys = found.bones.reduce((sum, bone) => sum + keyCount(bone), 0);
      return [
        found.bones.length > MAX_MOVES &&
          `${found.bones.length} moving bones, more than ${MAX_MOVES}`,
        keys > MAX_KEYS && `${keys} keys, more than ${MAX_KEYS}`,
      ];
    }
  );
  if (problem) return { ...NO_MOVING_PARTS, problem, held };
  if (entry === null) return { ...NO_MOVING_PARTS, held };
  return {
    ...NO_MOVING_PARTS,
    entry: { unit, ...entry },
    seams: seams.length > 0 ? `${seams.join(', ')} ends its loop away from where it starts` : null,
    held,
    looped: entry.bones.filter((bone) => bone[3] > 0).length,
  };
}

export function movingParts(parts) {
  try {
    return readMoves(parts);
  } catch (error) {
    return { ...NO_MOVING_PARTS, problem: `they could not be read: ${error.message}` };
  }
}
