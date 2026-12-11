import { round4 } from './hologramSkins.mjs';
import {
  about,
  add,
  angleBetween,
  boundParts,
  compose,
  dot,
  fitSpin,
  heldBones,
  IDENTITY,
  inverse,
  isStill,
  loopSamples,
  partEntry,
  rotate,
  round6,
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
  const column = (j) => [matrix[j * 4], matrix[j * 4 + 1], matrix[j * 4 + 2]];
  const [x, y, z] = [column(0), column(1), column(2)];
  const handed = dot(x, [
    y[1] * z[2] - y[2] * z[1],
    y[2] * z[0] - y[0] * z[2],
    y[0] * z[1] - y[1] * z[0],
  ]);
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

const lerp = (from, to, share) => from.map((value, i) => value + (to[i] - value) * share);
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

export function hullMoves({ bones, base, layer, drawn, size, attached = [], lights = [] }) {
  const poses = skeletonPoses({ bones, base, layer, masks: true });
  const motions = new Map();
  const motionOf = (index) => {
    if (!motions.has(index)) motions.set(index, measure(index));
    return motions.get(index);
  };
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
    const posed = !isStill([first], bind.position, size);
    const samples = lengths.length === 0 ? [] : loopSamples(poses, chain, lengths[0]);
    if (isStill(samples, bind.position, size)) {
      if (!posed) return STILL;
      return { track: keyedTrack([first], IDENTITY.position, 0, size), plain: false };
    }
    const spin = fitSpin(samples, bind.position, size);
    const moved = spin
      ? samples.map((sample) => turnedAbout(spin, sample.time - samples[0].time))
      : samples;
    return {
      track: keyedTrack(
        moved.map((sample) => compose(first, sample)),
        spin ? spin.pivot : bind.position,
        lengths[0],
        size
      ),
      plain: spin !== null && !posed,
    };
  };
  const tracks = bones.map(() => null);
  for (const index of drawn) {
    const { track, refused } = motionOf(index);
    if (refused) return { tracks, refused, held: 0, follows: [], plain: true };
    if (track) tracks[index] = track;
  }
  const isHeld = heldBones(bones, attached, (index) => motionOf(index).still === true);
  let held = 0;
  for (let index = 0; index < tracks.length; index++) {
    if (tracks[index] === null || !isHeld(index)) continue;
    tracks[index] = null;
    held += 1;
  }
  const followed = lights.map((index) =>
    index === null || index < 0 || index >= bones.length || isHeld(index) ? null : index
  );
  const used = [
    ...[...drawn].filter((index) => tracks[index] !== null),
    ...followed.filter((index) => index !== null),
  ].map(motionOf);
  return {
    tracks,
    refused: null,
    held,
    follows: followed.map((index) => (index === null ? null : (motionOf(index).track ?? null))),
    plain: used.every((motion) => !motion.track || motion.plain),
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

export const NO_MOVING_PARTS = Object.freeze({
  entry: null,
  refused: null,
  problem: null,
  held: 0,
  looped: 0,
});

export function movingParts(parts) {
  const { bones, mesh, shown, base, layer } = parts;
  const bound = boundParts(parts);
  if (bound === null) return NO_MOVING_PARTS;
  const { tracks, refused, held, follows, plain } = hullMoves({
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
  const row = (track) => moveRow(track, unit);
  const found = partEntry(tracks.map(row), bound.source, shown(), follows.map(row));
  if (found.entry === null) return { ...NO_MOVING_PARTS, held };
  const keys = found.entry.bones.reduce((sum, bone) => sum + keyCount(bone), 0);
  const problem = [
    found.missing > 0 && `${found.missing} shown vertices are not in its mesh`,
    found.unclear > 0 && `${found.unclear} vertices sit on two bones`,
    found.entry.bones.length > MAX_MOVES &&
      `${found.entry.bones.length} moving bones, more than ${MAX_MOVES}`,
    keys > MAX_KEYS && `${keys} keys, more than ${MAX_KEYS}`,
  ].find(Boolean);
  if (problem) return { ...NO_MOVING_PARTS, problem, held };
  return {
    ...NO_MOVING_PARTS,
    entry: { unit, ...found.entry },
    held,
    looped: found.entry.bones.filter((bone) => bone[3] > 0).length,
  };
}
