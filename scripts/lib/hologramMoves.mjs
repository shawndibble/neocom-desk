import { HULL_STRIDE, round4, runLengths } from './hologramSkins.mjs';
import {
  about,
  add,
  angleBetween,
  boundParts,
  compose,
  conjugate,
  cross,
  dot,
  fitSpin,
  hullMotions,
  IDENTITY,
  inverse,
  isStill,
  listedParts,
  loopSamples,
  multiply,
  placedSize,
  rotate,
  round6,
  scale,
  skeletonPoses,
  STANCE_CLIPS,
  STILL,
  subtract,
  unit,
} from './hologramSpins.mjs';

const DEGREE = Math.PI / 180;

export const MAX_MOVES = 64;
export const MAX_KEYS = 2048;
export const MAX_STANCE_KEYS = 16384;
export const LOOSER = [1, 2, 4];

export const MOVE_FIT = {
  angle: 0.25 * DEGREE,
  offset: 0.0005,
  arc: 150 * DEGREE,
  boundAngle: 0.1 * DEGREE,
  boundOffset: 0.001,
  boundScale: 0.001,
  size: 0.001,
  round: Math.PI,
  short: 3,
};

const TURN_SCALE = 30000;
const SHIFT_STEPS = 100000;
const STRAIGHT = 0.9999995;

export function rigidOf(matrix) {
  if (!matrix || matrix.length !== 16) return null;
  const column = (j) => [matrix[j * 4], matrix[j * 4 + 1], matrix[j * 4 + 2]];
  const axes = [column(0), column(1), column(2)];
  const lengths = axes.map((axis) => Math.hypot(...axis));
  const size = (lengths[0] + lengths[1] + lengths[2]) / 3;
  const even = lengths.every((length) => Math.abs(length - size) <= MOVE_FIT.boundScale * size);
  if (!even || size === 0 || dot(axes[0], cross(axes[1], axes[2])) < 0) return null;
  const [x, y, z] = axes.map((axis) => scale(axis, 1 / size));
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
  return { rotation: unit(rotation), position: [matrix[12], matrix[13], matrix[14]], size };
}

export function isBound(bind, placed, size) {
  if (!placed) return false;
  const left = compose(bind, placed);
  return (
    angleBetween(left.rotation, IDENTITY.rotation) <= MOVE_FIT.boundAngle &&
    Math.hypot(...left.position) <= MOVE_FIT.boundOffset * size &&
    Math.abs(left.size - 1) <= MOVE_FIT.boundScale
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

export function keyedTrack(placings, pivot, duration, size, loose = 1) {
  const turns = placings.map((placing) => placing.rotation);
  const shifts = placings.map((placing) => shiftOf(placing, pivot));
  const turnKeys = keysOf(turns, slerp, angleBetween, MOVE_FIT.angle * loose, MOVE_FIT.arc);
  const shiftKeys = keysOf(shifts, lerp, distance, MOVE_FIT.offset * size * loose);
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

const placeOf = (sample, near) => add(rotate(sample.rotation, near), sample.position);

const endsAway = (samples, near, size) => ({
  turned: angleBetween(samples[0].rotation, samples.at(-1).rotation) > MOVE_FIT.angle,
  shifted:
    distance(placeOf(samples[0], near), placeOf(samples.at(-1), near)) > MOVE_FIT.offset * size,
});

export function unsized(placing, pivot) {
  const size = placedSize(placing);
  if (size === 1) return placing;
  const { rotation, position } = placing;
  const kept = add(rotate(rotation, scale(pivot, size)), position);
  return { rotation, position: subtract(kept, rotate(rotation, pivot)) };
}

export function turnOnLine(samples, near, size) {
  const steps = samples.slice(1).map((sample, i) => {
    let step = multiply(sample.rotation, conjugate(samples[i].rotation));
    if (step[3] < 0) step = step.map((value) => -value);
    const angle = 2 * Math.atan2(Math.hypot(step[0], step[1], step[2]), step[3]);
    return scale(unit(step.slice(0, 3)), angle);
  });
  const sum = steps.reduce(add, [0, 0, 0]);
  if (Math.hypot(...sum) < MOVE_FIT.angle) return null;
  const axis = unit(sum);
  let angle = 0;
  const angles = [0, ...steps.map((step) => (angle += dot(step, axis)))];
  const onLine = samples.every((sample, i) => {
    const moved = subtract(placeOf(sample, near), near);
    const off = subtract(moved, scale(axis, dot(moved, axis)));
    return (
      angleBetween(sample.rotation, about(axis, angles[i])) <= MOVE_FIT.angle &&
      Math.hypot(...off) <= MOVE_FIT.offset * size
    );
  });
  return onLine ? { axis, angle } : null;
}

const WHOLE = 2 * Math.PI;
const shortOfWhole = (angle) => {
  const part = Math.abs(angle) % WHOLE;
  return Math.min(part, WHOLE - part);
};

export function hullMoves({
  bones,
  base,
  layer,
  stance,
  drawn,
  size,
  attached = [],
  lights = [],
  loose = 1,
}) {
  const poses = skeletonPoses({ bones, base, layer, stance, masks: true, sized: true });
  const resized = new Set();
  const measure = (index) => {
    const bone = bones[index];
    const chain = poses.chainOf(index);
    const lengths = poses.lengths(chain);
    if (lengths.length > 1) return { refused: `${bone.name} follows loops of two lengths` };
    const bind = poses.bind(chain);
    if (!isBound(bind, bone.placed, size))
      return { refused: `${bone.name} is not bound where its skeleton puts it` };
    const origin = bind.position;
    const posed = compose(poses.posed(chain, 0), inverse(bind));
    const loop = lengths.length === 0 ? [] : loopSamples(poses, chain, lengths[0]);
    if ([posed, ...loop].some((placing) => Math.abs(placing.size - 1) > MOVE_FIT.size))
      resized.add(bone.name);
    const first = unsized(posed, origin);
    const samples = loop.map((sample) => unsized(sample, origin));
    const more = { plain: false, seam: false, carry: null };
    const rest = isStill([first], origin, size)
      ? null
      : { ...keyedTrack([first], IDENTITY.position, 0, size), ...more };
    if (isStill(samples, origin, size)) return rest ? { still: true, value: rest, rest } : STILL;
    const spin = fitSpin(samples, origin, size);
    const moved = spin
      ? samples.map((sample) => turnedAbout(spin, sample.time - samples[0].time))
      : samples;
    const span = samples.at(-1).time - samples[0].time;
    const turned = spin
      ? { axis: spin.axis, angle: spin.rate * span }
      : turnOnLine(samples, origin, size);
    const ends = endsAway(moved, origin, size);
    const carry =
      turned !== null &&
      !ends.shifted &&
      Math.abs(turned.angle) >= MOVE_FIT.round &&
      shortOfWhole(turned.angle) > (MOVE_FIT.short * Math.abs(turned.angle)) / (samples.length - 1)
        ? { axis: rotate((spin ? first : posed).rotation, turned.axis), angle: turned.angle }
        : null;
    const placings = spin
      ? moved.map((sample) => compose(first, sample))
      : loop.map((sample) => unsized(compose(posed, sample), origin));
    return {
      rest,
      value: {
        ...keyedTrack(placings, spin ? spin.pivot : origin, lengths[0], size, loose),
        ...more,
        plain: spin !== null && rest === null,
        seam: !carry && !spin && (ends.turned || ends.shifted) && bone.name,
        carry,
      },
    };
  };
  const { values, refused, holding, follows } = hullMotions({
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
    holds: holding.map((index) => bones[index].name),
    follows,
    plain: used.every((track) => track.plain),
    seams: [...new Set(used.map((track) => track.seam).filter(Boolean))],
    sizes: [...resized],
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
  notes: Object.freeze([]),
  held: 0,
  looped: 0,
});

const round9 = (value) => Math.round(value * 1e9) / 1e9 || 0;
const noted = (names, said) => (names.length > 0 ? [`${names.join(', ')} ${said}`] : []);
const keysIn = (entry) => entry.bones.reduce((sum, bone) => sum + keyCount(bone), 0);

const carriedTurn = (number, { axis, angle }) => [number, ...axis.map(round6), round9(angle)];

const sameRow = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function joinedClips(lists, still) {
  return lists[0].map((_, i) =>
    lists.every((list) => list[i] === null) ? null : lists.map((list) => list[i] ?? still)
  );
}

function stanceEntry(rows) {
  const parts = rows.flatMap((clips, i) =>
    clips.some((row) => !sameRow(row, clips[0])) ? [i + 1] : []
  );
  if (parts.length === 0) return null;
  return {
    bones: parts,
    ...Object.fromEntries(
      STANCE_CLIPS.map(({ key }, clip) => [key, parts.map((number) => rows[number - 1][clip])])
    ),
  };
}

function riderRuns(followed, lights, cones) {
  const runs = {};
  const add = (key, numbers) => {
    runs[key] = numbers.some((number) => number > 0) ? runLengths(numbers) : undefined;
  };
  add('lights', followed.slice(0, lights));
  add('cones', followed.slice(lights, lights + cones));
  add('engines', followed.slice(lights + cones));
  return runs;
}

function fittedMoves(parts, bound, loose) {
  const { bones, mesh, base, layer, stances = [], riderCones = 0 } = parts;
  const riding = stances.length > 0;
  const measured = (stances.length > 0 ? stances : [undefined]).map((stance) =>
    hullMoves({
      bones,
      base,
      layer,
      stance,
      drawn: bound.drawn,
      size: mesh.size,
      attached: riding ? [] : bound.attached,
      lights: riding ? [...bound.lights, ...bound.riders] : bound.lights,
      loose,
    })
  );
  const refused = measured.find((clip) => clip.refused)?.refused;
  if (refused) return { fit: { ...NO_MOVING_PARTS, refused }, crowded: false };
  const [idle] = measured;
  const holds = [...new Set(measured.flatMap((clip) => clip.holds))];
  const held = holds.length;
  const kept = noted(holds, 'held at the idle pose for the spotlight or engine it carries');
  const none = { ...NO_MOVING_PARTS, held, notes: kept };
  if (measured.every((clip) => clip.plain)) return { fit: none, crowded: false };
  const unit = moveUnit(mesh.size);
  const still = keyedTrack([IDENTITY], IDENTITY.position, 0, mesh.size);
  const tracks = joinedClips(
    measured.map((clip) => clip.tracks),
    still
  );
  const follows = joinedClips(
    measured.map((clip) => clip.follows),
    still
  );
  const idleKeys = (found) => keysIn({ bones: found.bones.map((clips) => clips[0]) });
  const stanceKeys = (found) => keysIn({ bones: found.bones.flat() });
  const tooManyKeys = (found) =>
    (idleKeys(found) > MAX_KEYS && `${idleKeys(found)} keys, more than ${MAX_KEYS}`) ||
    (stanceKeys(found) > MAX_STANCE_KEYS &&
      `${stanceKeys(found)} stance keys, more than ${MAX_STANCE_KEYS}`);
  const listed = listedParts(
    parts,
    bound,
    tracks,
    follows,
    (clips) => clips?.map((track) => moveRow(track, unit)) ?? null,
    (found) => [
      found.bones.length > MAX_MOVES &&
        `${found.bones.length} moving bones, more than ${MAX_MOVES}`,
      tooManyKeys(found),
    ],
    true
  );
  const { numbers, problem, shared } = listed;
  if (problem) return { fit: { ...none, problem }, crowded: problem === tooManyKeys(listed.entry) };
  if (listed.entry === null) return { fit: none, crowded: false };
  const entry = {
    ...listed.entry,
    bones: listed.entry.bones.map((clips) => clips[0]),
    ...(riding ? riderRuns(numbers.slice(bones.length), bound.lights.length, riderCones) : {}),
  };
  const turns = new Map();
  [...tracks, ...follows].forEach((clips, i) => {
    if (clips?.[0].carry && numbers[i] > 0) turns.set(numbers[i], clips[0].carry);
  });
  const carries = [...turns]
    .sort(([a], [b]) => a - b)
    .flatMap(([number, turn]) => carriedTurn(number, turn));
  const stance = stances.length > 0 ? stanceEntry(listed.entry.bones) : null;
  const fit = {
    ...NO_MOVING_PARTS,
    entry: { unit, ...entry, ...(carries.length > 0 ? { carries } : {}) },
    ...(stance ? { stances: stance } : {}),
    notes: [
      ...noted(idle.seams, 'ends its loop away from where it starts'),
      ...noted(
        [...new Set(measured.flatMap((clip) => clip.sizes))],
        'changes size, and is shown at the size it is bound at'
      ),
      ...kept,
      ...(shared > 0 ? [`${shared} vertices two parts share follow one of them`] : []),
      ...(loose > 1
        ? [`its keys are fitted ${loose} times looser, to stay under ${MAX_KEYS}`]
        : []),
    ],
    held,
    looped: entry.bones.filter((bone) => bone[3] > 0).length,
  };
  return { fit, crowded: false };
}

function readMoves(parts) {
  const bound = boundParts(parts);
  if (bound === null) return NO_MOVING_PARTS;
  let found = null;
  for (const loose of LOOSER) {
    found = fittedMoves(parts, bound, loose);
    if (!found.crowded) break;
  }
  return found.fit;
}

export function movingParts(parts) {
  try {
    return readMoves(parts);
  } catch (error) {
    return { ...NO_MOVING_PARTS, problem: `they could not be read: ${error.message}` };
  }
}
