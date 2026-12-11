import { describe, expect, it } from 'vitest';
import {
  hullMoves,
  isBound,
  keyedTrack,
  keysOf,
  MAX_KEYS,
  MAX_MOVES,
  moveRow,
  moveUnit,
  movingParts,
  restPlaced,
  rigidOf,
  slerp,
} from './hologramMoves.mjs';
import { about, angleBetween, inverse, rotate } from './hologramSpins.mjs';

const identity = [0, 0, 0, 1];
const close = (actual, expected, digits = 4) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], digits));

const matrixOf = ({ rotation, position }, size = 1) => {
  const column = (axis) => rotate(rotation, axis).map((value) => value * size);
  return [
    ...column([1, 0, 0]),
    0,
    ...column([0, 1, 0]),
    0,
    ...column([0, 0, 1]),
    0,
    ...position,
    1,
  ];
};

describe('rigidOf', () => {
  it('is nothing for a bone with no matrix', () => {
    expect(rigidOf(undefined)).toBeNull();
    expect(rigidOf(null)).toBeNull();
    expect(rigidOf([1, 0, 0])).toBeNull();
  });

  it('reads the turn and the place of a matrix whose rows are the axes', () => {
    const placing = { rotation: about([0, 0, 1], Math.PI / 2), position: [1, 2, 3] };
    const read = rigidOf(matrixOf(placing));
    expect(angleBetween(read.rotation, placing.rotation)).toBeCloseTo(0, 6);
    close(rotate(read.rotation, [1, 0, 0]), [0, 1, 0]);
    expect(read.position).toEqual([1, 2, 3]);
  });

  it('reads turns of more than half a turn about each axis', () => {
    for (const axis of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ]) {
      const rotation = about(axis, 3);
      const read = rigidOf(matrixOf({ rotation, position: [0, 0, 0] }));
      expect(angleBetween(read.rotation, rotation)).toBeCloseTo(0, 6);
    }
  });

  it('is nothing for a matrix that changes size or mirrors', () => {
    const placing = { rotation: identity, position: [0, 0, 0] };
    expect(rigidOf(matrixOf(placing, 1.5))).toBeNull();
    expect(rigidOf([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1])).toBeNull();
  });
});

describe('isBound', () => {
  const bind = { rotation: about([0, 1, 0], 1), position: [10, 0, 0] };

  it('takes a bone whose own inverse matrix undoes the pose its skeleton gives it', () => {
    expect(isBound(bind, inverse(bind), 100)).toBe(true);
  });

  it('refuses one bound elsewhere, or with no plain matrix', () => {
    const off = inverse({ ...bind, position: [10.2, 0, 0] });
    expect(isBound(bind, off, 100)).toBe(false);
    expect(isBound(bind, off, 1000)).toBe(true);
    expect(isBound(bind, inverse({ ...bind, rotation: about([0, 1, 0], 1.01) }), 100)).toBe(false);
    expect(isBound(bind, null, 100)).toBe(false);
  });
});

describe('slerp', () => {
  it('turns evenly between two turns about one axis, the short way round', () => {
    const from = about([0, 0, 1], 0.2);
    const to = about([0, 0, 1], 2.2);
    expect(angleBetween(slerp(from, to, 0.25), about([0, 0, 1], 0.7))).toBeCloseTo(0, 6);
    const flipped = to.map((value) => -value);
    expect(angleBetween(slerp(from, flipped, 0.25), about([0, 0, 1], 0.7))).toBeCloseTo(0, 6);
  });

  it('is its ends at 0 and 1, and steady when both are the same', () => {
    const from = about([1, 0, 0], 1);
    const to = about([0, 1, 0], 2);
    close(slerp(from, to, 0), from, 6);
    close(slerp(from, to, 1), to, 6);
    close(slerp(from, from, 0.5), from, 6);
  });
});

describe('keysOf', () => {
  const between = (a, b, share) => a + (b - a) * share;
  const apart = (a, b) => Math.abs(a - b);

  it('keeps one key of a value that never leaves its place', () => {
    expect(keysOf([5, 5.01, 5, 4.99], between, apart, 0.02)).toEqual([0]);
  });

  it('keeps the ends of a straight run and every corner', () => {
    expect(keysOf([0, 1, 2, 3, 3, 3, 2, 1, 0], between, apart, 0.01)).toEqual([0, 3, 5, 8]);
  });

  it('keeps both sides of a jump', () => {
    expect(keysOf([0, 0, 0, 9, 9, 9], between, apart, 0.01)).toEqual([0, 2, 3, 5]);
  });

  it('never spans further than its reach, however well the middle fits', () => {
    expect(keysOf([0, 1, 2, 3, 4, 5, 6], between, apart, 0.01, 2.5)).toEqual([0, 2, 4, 6]);
  });
});

describe('keyedTrack', () => {
  it('keeps a turn about its pivot as turns only, a third of a turn apart at most', () => {
    const pivot = [5, 0, 0];
    const placings = Array.from({ length: 121 }, (_, i) => {
      const rotation = about([0, 0, 1], (2 * Math.PI * i) / 120);
      return { rotation, position: pivot.map((value, a) => value - rotate(rotation, pivot)[a]) };
    });
    const track = keyedTrack(placings, pivot, 4, 100);
    expect(track.duration).toBe(4);
    expect(track.steps).toBe(120);
    expect(track.shift).toEqual([[0, [0, 0, 0]]]);
    expect(track.turn.map(([step]) => step)).toEqual([0, 50, 100, 120]);
  });

  it('keeps a slide as shifts only, with a key at each change of pace', () => {
    const placings = Array.from({ length: 9 }, (_, i) => ({
      rotation: identity,
      position: [0, Math.min(i, 4), 0],
    }));
    const track = keyedTrack(placings, [1, 1, 1], 2, 100);
    expect(track.turn).toEqual([[0, identity]]);
    expect(track.shift).toEqual([
      [0, [0, 0, 0]],
      [4, [0, 4, 0]],
      [8, [0, 4, 0]],
    ]);
  });

  it('has no loop for a part that only holds a pose', () => {
    const track = keyedTrack([{ rotation: identity, position: [0, 3, 0] }], [0, 0, 0], 0, 100);
    expect(track).toEqual({
      pivot: [0, 0, 0],
      duration: 0,
      steps: 0,
      turn: [[0, identity]],
      shift: [[0, [0, 3, 0]]],
    });
  });
});

describe('moveRow', () => {
  it('lists the pivot, the loop, then the turn keys and the shift keys as whole numbers', () => {
    const track = {
      pivot: [1.00004, 2, 3],
      duration: 2.5,
      steps: 75,
      turn: [
        [0, identity],
        [75, [0, 0, -1, 0]],
      ],
      shift: [[0, [0.5, 0, -0.25]]],
    };
    expect(moveRow(track, 0.01)).toEqual([
      1, 2, 3, 2.5, 75, 2, 0, 0, 0, 0, 30000, 75, 0, 0, -30000, 0, 0, 50, 0, -25,
    ]);
  });

  it('writes a turn and its negative, which are one turn, the same way', () => {
    const turn = about([0, 1, 0], 1);
    const row = (rotation) =>
      moveRow({ pivot: [0, 0, 0], duration: 0, steps: 0, turn: [[0, rotation]], shift: [] }, 1);
    expect(row(turn.map((value) => -value))).toEqual(row(turn));
  });

  it('is nothing for no track', () => {
    expect(moveRow(null, 1)).toBeNull();
  });
});

describe('moveUnit', () => {
  it('is a hundred-thousandth of the hull, to four figures', () => {
    expect(moveUnit(130)).toBe(0.0013);
    expect(moveUnit(5500.123)).toBe(0.055);
  });
});

const constant = (value) => ({ degree: 0, knots: [], controls: [value] });
const parked = { degree: 0, knots: [], controls: [] };
const turning = (axis, turns, duration, count = 48) => ({
  degree: 1,
  knots: Array.from({ length: count + 1 }, (_, i) => (duration * i) / count),
  controls: Array.from({ length: count + 1 }, (_, i) =>
    about(axis, (2 * Math.PI * turns * i) / count)
  ),
});
const sliding = (from, to, duration) => ({
  degree: 1,
  knots: [0, duration / 2, duration],
  controls: [from, to, from],
});
const linear = (from, to, duration) => ({ degree: 1, knots: [0, duration], controls: [from, to] });
const track = (orientation, position = parked) => ({ orientation, position, scaled: false });
const bone = (name, parent, position, more = {}) => ({
  name,
  parent,
  position,
  orientation: identity,
  layered: false,
  masked: false,
  placed: null,
  ...more,
});
const bound = (bones) =>
  bones.map((each, index) => {
    let position = [0, 0, 0];
    for (let i = index; i >= 0; i = bones[i].parent)
      position = position.map((value, axis) => value + bones[i].position[axis]);
    return { ...each, placed: inverse({ rotation: identity, position }) };
  });

describe('hullMoves', () => {
  const bones = bound([
    bone('Root', -1, [0, 0, 0]),
    bone('Piston', 0, [0, 5, 0]),
    bone('Rotor', 0, [5, 0, 0]),
    bone('Flap', 0, [-5, 0, 0]),
    bone('Fan', 0, [0, 0, 5]),
  ]);
  const base = {
    duration: 4,
    tracks: new Map([
      ['Root', track(parked)],
      ['Piston', track(parked, sliding([0, 5, 0], [0, 7, 0], 4))],
      ['Rotor', track(turning([0, 0, 1], 1, 4), constant([5, 0, 0]))],
      ['Flap', track(constant(about([1, 0, 0], 0.5)), constant([-5, 0, 0]))],
      ['Fan', track(turning([0, 1, 0], 1, 4), constant([0, 0, 8]))],
    ]),
  };
  const moves = (more = {}) =>
    hullMoves({ bones, base, layer: null, drawn: new Set([0, 1, 2, 3, 4]), size: 50, ...more });

  it('keys a slide from its place in the idle pose, out and back', () => {
    const { tracks, refused, plain } = moves();
    expect(refused).toBeNull();
    expect(plain).toBe(false);
    expect(tracks[0]).toBeNull();
    expect(tracks[1].duration).toBe(4);
    expect(tracks[1].turn).toHaveLength(1);
    expect(tracks[1].shift.map(([step]) => step)).toEqual([0, 60, 120]);
    close(tracks[1].shift[1][1], [0, 2, 0]);
  });

  it('keys a steady turn about its pivot with no shift', () => {
    const { tracks } = moves();
    close(tracks[2].pivot, [5, 0, 0], 3);
    expect(tracks[2].shift).toHaveLength(1);
    close(tracks[2].shift[0][1], [0, 0, 0], 3);
    expect(tracks[2].turn.at(-1)[0]).toBe(tracks[2].steps);
  });

  it('holds a part the idle loop keeps away from its bind pose, with no loop', () => {
    const { tracks } = moves();
    expect(tracks[3].duration).toBe(0);
    expect(angleBetween(tracks[3].turn[0][1], about([1, 0, 0], 0.5))).toBeCloseTo(0, 6);
    close(
      rotate(tracks[3].turn[0][1], [-5, 0, 0]).map((v, i) => v + tracks[3].shift[0][1][i]),
      [-5, 0, 0]
    );
  });

  it('turns a part about where the idle loop puts it, not where it is bound', () => {
    const { tracks } = moves();
    close(tracks[4].shift[0][1], [0, 0, 3], 3);
    close(tracks[4].pivot, [0, 0, 5], 3);
  });

  it('is plain when every part turns steadily from its bind pose, as slice 1 shows it', () => {
    expect(moves({ drawn: new Set([0, 2]) }).plain).toBe(true);
    expect(moves({ drawn: new Set([0, 2, 3]) }).plain).toBe(false);
    expect(moves({ drawn: new Set([0, 2]), lights: [1] }).plain).toBe(false);
  });

  it('leaves at its bind pose a bone another mask drives', () => {
    const masked = bones.map((each) => (each.name === 'Flap' ? { ...each, masked: true } : each));
    const { tracks } = hullMoves({
      bones: masked,
      base,
      layer: null,
      drawn: new Set([0, 3]),
      size: 50,
    });
    expect(tracks[3]).toBeNull();
  });

  it('holds a moving bone that something is attached to at its first idle pose', () => {
    const { tracks, held, follows } = moves({ attached: [1, 4], lights: [1, 2, 4, null] });
    expect(tracks[1]).toBeNull();
    expect(tracks[4].duration).toBe(0);
    expect(tracks[4].turn).toHaveLength(1);
    close(tracks[4].shift[0][1], [0, 0, 3], 3);
    expect(held).toBe(2);
    expect(follows[0]).toBeNull();
    expect(follows[1]).toBe(tracks[2]);
    expect(follows[2]).toBe(tracks[4]);
    expect(follows[3]).toBeNull();
  });

  it('does not hold what a posed part that never moves carries', () => {
    const carried = bound([...bones, bone('Wheel', 3, [0, 2, 0])]);
    const tracks = new Map([
      ...base.tracks,
      ['Wheel', track(turning([0, 0, 1], 1, 4), constant([0, 2, 0]))],
    ]);
    const found = hullMoves({
      bones: carried,
      base: { ...base, tracks },
      layer: null,
      drawn: new Set([0, 3, 5]),
      size: 50,
      attached: [3],
    });
    expect(found.held).toBe(0);
    expect(found.tracks[3].duration).toBe(0);
    expect(found.tracks[5].duration).toBe(4);
  });

  it('names a keyed bone whose loop ends away from where it starts', () => {
    const open = new Map([
      ...base.tracks,
      ['Piston', track(parked, linear([0, 5, 0], [0, 7, 0], 4))],
    ]);
    expect(moves().seams).toEqual([]);
    expect(moves({ base: { ...base, tracks: open } }).seams).toEqual(['Piston']);
  });

  it('refuses a hull with a bone whose size is animated, or bound at another size', () => {
    const scaled = {
      ...base,
      tracks: new Map([...base.tracks, ['Rotor', { ...base.tracks.get('Rotor'), scaled: true }]]),
    };
    expect(moves({ base: scaled }).refused).toBe('Rotor changes size');
    const loose = bones.map((each) => (each.name === 'Flap' ? { ...each, placed: null } : each));
    expect(
      hullMoves({ bones: loose, base, layer: null, drawn: new Set([3]), size: 50 }).refused
    ).toBe('Flap is not bound where its skeleton puts it');
  });
});

describe('movingParts', () => {
  const up = [0, 0, 1];
  const hull = (count, tracks) => {
    const bones = bound([
      bone('Root', -1, [0, 0, 0]),
      ...Array.from({ length: count }, (_, i) => bone(`Part${i}`, 0, [i + 1, 0, 0])),
    ]);
    const places = bones.map((_, i) => i);
    return {
      bones,
      bindings: bones.map((each) => each.name),
      vertexBindings: places,
      mesh: {
        size: 50,
        vertices: places.map((x) => ({ position: [x, 0, 0], normal: up, uv: [0, 0] })),
        parts: new Map([[0, [places]]]),
      },
      shown: () => ({
        origin: [0, 0, 0],
        step: 0.5,
        vertices: places.length,
        vertexData: Float32Array.from(places.flatMap((x) => [x, 0, 0, ...up, 0, 0])),
      }),
      base: { duration: 4, tracks: new Map(bones.slice(1).map((each, i) => tracks(each, i))) },
      layer: null,
    };
  };
  const slides = (each, i) => [
    each.name,
    track(parked, sliding(each.position, [each.position[0], 1 + i, 0], 4)),
  ];
  const turns = (each) => [each.name, track(turning(up, 1, 4), constant(each.position))];

  it('gives the entry of a hull whose parts slide: its unit, bones and vertex runs', () => {
    const found = movingParts(hull(2, slides));
    expect(found.refused).toBeNull();
    expect(found.problem).toBeNull();
    expect(found.looped).toBe(2);
    expect(found.entry.unit).toBe(0.0005);
    expect(found.entry.vertices).toEqual([0, 1, 1, 1, 2, 1]);
    expect(found.entry.bones[0].slice(0, 6)).toEqual([1, 0, 0, 4, 120, 1]);
    expect(found.entry.bones[0].slice(6)).toEqual([
      0, 0, 0, 0, 30000, 0, 0, 0, 0, 60, 0, 2000, 0, 120, 0, 0, 0,
    ]);
  });

  it('has no entry for a hull slice 1 already shows whole', () => {
    expect(movingParts(hull(2, turns))).toEqual({
      seams: null,
      entry: null,
      refused: null,
      problem: null,
      held: 0,
      looped: 0,
    });
  });

  it('names the problem of a hull that would take more keys than a hull may', () => {
    const jumpy = (each) => [
      each.name,
      track(parked, {
        degree: 0,
        knots: Array.from({ length: 2000 }, (_, i) => i / 20),
        controls: Array.from({ length: 2000 }, (_, i) => [1, i % 2, 0]),
      }),
    ];
    const busy = hull(1, jumpy);
    busy.base.duration = 100;
    expect(movingParts(busy)).toMatchObject({
      entry: null,
      problem: expect.stringMatching(new RegExp(`^\\d+ keys, more than ${MAX_KEYS}$`)),
    });
  });

  it('names the problem, and does not throw, when the parts cannot be read', () => {
    const broken = hull(1, slides);
    broken.shown = () => {
      throw new Error('no mesh');
    };
    expect(movingParts(broken)).toEqual({
      seams: null,
      entry: null,
      refused: null,
      problem: 'they could not be read: no mesh',
      held: 0,
      looped: 0,
    });
  });

  it('names the bones whose loop ends away from where it starts, and still gives the entry', () => {
    const open = (each) => [each.name, track(parked, linear(each.position, [9, 9, 0], 4))];
    const found = movingParts(hull(1, open));
    expect(found.entry.bones).toHaveLength(1);
    expect(found.seams).toBe('Part0 ends its loop away from where it starts');
    expect(movingParts(hull(1, slides)).seams).toBeNull();
  });

  it('names the problem of more moving bones than the shaders hold', () => {
    expect(movingParts(hull(MAX_MOVES, slides)).entry.bones).toHaveLength(MAX_MOVES);
    const over = movingParts(hull(MAX_MOVES + 1, slides));
    expect(over.entry).toBeNull();
    expect(over.problem).toBe(`${MAX_MOVES + 1} moving bones, more than ${MAX_MOVES}`);
  });
});

describe('restPlaced', () => {
  const vertices = (rows) => Float32Array.from(rows.flat());

  it('puts each vertex and its normal where its bone holds it at the start of the loop', () => {
    const quarter = about([0, 1, 0], Math.PI / 2);
    const turned = {
      pivot: [1, 0, 0],
      duration: 2,
      steps: 60,
      turn: [
        [0, quarter],
        [60, identity],
      ],
      shift: [
        [0, [0, 0.5, 0]],
        [60, [0, 3, 0]],
      ],
    };
    const raised = {
      pivot: [0, 0, 0],
      duration: 0,
      steps: 0,
      turn: [[0, identity]],
      shift: [[0, [0, 2, 0]]],
    };
    const unit = 0.01;
    const entry = {
      unit,
      bones: [moveRow(turned, unit), moveRow(raised, unit)],
      vertices: [0, 1, 1, 1, 2, 1],
    };
    const placed = restPlaced(
      entry,
      vertices([
        [5, 5, 5, 0, 1, 0, 0.25, 0.75],
        [2, 0, 0, 1, 0, 0, 0.5, 0.5],
        [1, 1, 1, 0, 0, 1, 0, 0],
      ])
    );
    close([...placed.subarray(0, 8)], [5, 5, 5, 0, 1, 0, 0.25, 0.75]);
    close([...placed.subarray(8, 16)], [1, 0.5, -1, 0, 0, -1, 0.5, 0.5]);
    close([...placed.subarray(16, 24)], [1, 3, 1, 0, 0, 1, 0, 0]);
  });

  it('leaves the vertices as bound for a hull without keyed parts, or a list that does not fit', () => {
    const bound = vertices([[1, 2, 3, 0, 1, 0, 0, 0]]);
    expect(restPlaced(null, bound)).toBe(bound);
    expect(restPlaced({ unit: 1, bones: [], vertices: [1, 1] }, bound)).toBe(bound);
    expect(restPlaced({ unit: 1, bones: [], vertices: [0, 2] }, bound)).toBe(bound);
  });
});
