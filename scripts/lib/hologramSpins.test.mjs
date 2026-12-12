import { describe, expect, it } from 'vitest';
import {
  controllerLoops,
  curveValue,
  decodeCurve,
  fitSpin,
  hullSpins,
  isStill,
  MAX_SPINS,
  SPIN_FIT,
  spinEntry,
  turningParts,
  compose,
  inverse,
  sizeOf,
  skeletonPoses,
  STANCE_CLIPS,
  vertexBones,
} from './hologramSpins.mjs';
import { STANCE_CLIPS as CLIENT_CLIPS } from '../../src/features/fittings/ring/hologram/stances.ts';

const about = ([x, y, z], angle) => {
  const length = Math.hypot(x, y, z);
  const s = Math.sin(angle / 2) / length;
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
};

const close = (actual, expected, digits = 4) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i], digits));

describe('decodeCurve', () => {
  it('has no controls for an identity curve and one for a constant', () => {
    expect(decodeCurve({ format: 'DaIdentity', degree: 0 }).controls).toEqual([]);
    expect(
      decodeCurve({ format: 'D4Constant32f', degree: 0, Controls: [0, 0, 0, 1] }).controls
    ).toEqual([[0, 0, 0, 1]]);
    expect(
      decodeCurve({ format: 'D3Constant32f', degree: 0, Controls: [1, 2, 3] }).controls
    ).toEqual([[1, 2, 3]]);
  });

  it('splits float knots and controls by the number of knots', () => {
    const curve = decodeCurve({
      format: 'DaK32fC32f',
      degree: 1,
      Knots: [0, 1],
      Controls: [0, 0, 0, 1, 0, 1, 0, 0],
    });
    expect(curve.knots).toEqual([0, 1]);
    expect(curve.controls).toEqual([
      [0, 0, 0, 1],
      [0, 1, 0, 0],
    ]);
  });

  it('rebuilds the dropped component of a 15-bit quaternion and its sign', () => {
    const half = 16384;
    const top = half | 0x8000;
    const curve = decodeCurve({
      format: 'D4nK16uC15u',
      degree: 1,
      ScaleOffsetTableEntries: [0],
      OneOverKnotScale: [10],
      KnotsControls: [0, 20, half, top, top, top, top, top],
    });
    expect(curve.knots).toEqual([0, 2]);
    close(curve.controls[0], [0, 0, 0, 1], 3);
    close(curve.controls[1], [0, 0, 0, -1], 3);
  });

  it('puts a one-dimensional position curve along its scale and offset', () => {
    const curve = decodeCurve({
      format: 'D3I1K32fC32f',
      degree: 1,
      ControlScales: [0, 2, 0],
      ControlOffsets: [5, 1, 7],
      KnotsControls: [0, 4, 0, 3],
    });
    expect(curve.knots).toEqual([0, 4]);
    expect(curve.controls).toEqual([
      [5, 1, 7],
      [5, 7, 7],
    ]);
  });

  it('scales a three-dimensional quantised position curve and its truncated knot scale', () => {
    const one = 0x3f80;
    const curve = decodeCurve({
      format: 'D3K8uC8u',
      degree: 1,
      OneOverKnotScaleTrunc: [one],
      ControlScales: [1, 2, 3],
      ControlOffsets: [10, 20, 30],
      KnotsControls: [0, 5, 0, 0, 0, 1, 1, 1],
    });
    expect(curve.knots).toEqual([0, 5]);
    expect(curve.controls).toEqual([
      [10, 20, 30],
      [11, 22, 33],
    ]);
  });

  it('reads a quantised size curve as one size along every axis', () => {
    const one = 0x3f80;
    const curve = decodeCurve({
      format: 'D9I1K16uC16u',
      degree: 1,
      OneOverKnotScaleTrunc: [one],
      ControlScale: [0.5],
      ControlOffset: [1],
      KnotsControls: [0, 5, 0, 4],
    });
    expect(curve.knots).toEqual([0, 5]);
    expect(curve.controls).toEqual([
      [1, 0, 0, 0, 1, 0, 0, 0, 1],
      [3, 0, 0, 0, 3, 0, 0, 0, 3],
    ]);
  });

  it('refuses a format it does not know', () => {
    expect(() => decodeCurve({ format: 'D9I3K16uC16u', degree: 2 })).toThrow(/D9I3K16uC16u/);
  });
});

describe('curveValue', () => {
  it('is nothing for an identity curve and the control of a constant', () => {
    expect(curveValue({ degree: 0, knots: [], controls: [] }, 1)).toBeNull();
    expect(curveValue({ degree: 0, knots: [], controls: [[1, 2, 3]] }, 9)).toEqual([1, 2, 3]);
  });

  it('runs straight between the controls of a degree 1 curve', () => {
    const curve = { degree: 1, knots: [0, 2, 4], controls: [[0], [10], [0]] };
    close(curveValue(curve, 0), [0]);
    close(curveValue(curve, 1), [5]);
    close(curveValue(curve, 3), [5]);
    close(curveValue(curve, 4), [0]);
  });

  it('holds each key of a degree 0 curve until the next', () => {
    const curve = { degree: 0, knots: [0, 1, 2], controls: [[1], [2], [3]] };
    expect(curveValue(curve, 0.9)).toEqual([1]);
    expect(curveValue(curve, 1.5)).toEqual([2]);
    expect(curveValue(curve, 2)).toEqual([3]);
    expect(curveValue(curve, 5)).toEqual([3]);
  });

  it('blends three controls of a degree 2 curve by its knots', () => {
    const curve = { degree: 2, knots: [0, 1, 2, 3, 4], controls: [[0], [1], [2], [3], [4]] };
    close(curveValue(curve, 2.5), [2]);
    close(curveValue(curve, 3), [2.5]);
  });
});

describe('fitSpin', () => {
  const size = 100;
  const spinSamples = ({ axis, rate, pivot, count = 120, duration = 4, wobble = () => 0 }) =>
    Array.from({ length: count + 1 }, (_, i) => {
      const time = (duration * i) / count;
      const rotation = about(axis, rate * time + wobble(time));
      const turned = rotate(rotation, pivot);
      return { time, rotation, position: pivot.map((value, a) => value - turned[a]) };
    });
  const rotate = ([x, y, z, w], v) => {
    const cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    const u = [x, y, z];
    const first = cross(u, v).map((value, i) => value + w * v[i]);
    const second = cross(u, first);
    return v.map((value, i) => value + 2 * second[i]);
  };

  it('finds the axis, the rate and a pivot on the axis of a steady turn', () => {
    const fit = fitSpin(
      spinSamples({ axis: [0, 0, 1], rate: Math.PI, pivot: [3, 4, 0] }),
      [3, 4, 9],
      size
    );
    close(fit.axis, [0, 0, 1]);
    expect(fit.rate).toBeCloseTo(Math.PI, 4);
    close(fit.pivot, [3, 4, 9], 3);
  });

  it('gives a turn the other way a negative rate about the same axis, or the axis reversed', () => {
    const fit = fitSpin(
      spinSamples({ axis: [0, 1, 0], rate: -Math.PI / 2, pivot: [0, 0, 0] }),
      [0, 0, 0],
      size
    );
    expect(fit.rate * fit.axis[1]).toBeCloseTo(-Math.PI / 2, 4);
  });

  it('tells a part that never moves from one that does', () => {
    const parked = spinSamples({ axis: [0, 0, 1], rate: 0, pivot: [1, 2, 3] });
    const turning = spinSamples({ axis: [0, 0, 1], rate: 1, pivot: [1, 2, 3] });
    expect(isStill(parked, [1, 2, 3], size)).toBe(true);
    expect(isStill(turning, [1, 2, 3], size)).toBe(false);
  });

  it('refuses a turn whose rate is uneven beyond the tolerance', () => {
    const uneven = (limit) =>
      spinSamples({
        axis: [0, 0, 1],
        rate: Math.PI / 2,
        pivot: [0, 0, 0],
        wobble: (time) => limit * Math.sin((time * Math.PI) / 2),
      });
    const slack = (SPIN_FIT.hold * Math.PI) / 2;
    expect(fitSpin(uneven(slack * 0.4), [0, 0, 0], size)).not.toBeNull();
    expect(fitSpin(uneven(slack * 3), [0, 0, 0], size)).toBeNull();
  });

  it('allows a loop that holds its first frame at 24 a second, and no longer hold', () => {
    const held = (hold) => {
      const rate = (2 * Math.PI) / (4 - hold);
      return spinSamples({
        axis: [0, 0, 1],
        rate,
        pivot: [2, 0, 0],
        wobble: (time) => -rate * Math.min(time, hold),
      });
    };
    const fit = fitSpin(held(1 / 24), [2, 0, 0], size);
    expect(fit.rate).toBeCloseTo(Math.PI / 2, 4);
    expect(fitSpin(held(0.2), [2, 0, 0], size)).toBeNull();
  });

  it('refuses a steady turn whose loop does not end where it began', () => {
    const turning = (turns) =>
      spinSamples({ axis: [0, 0, 1], rate: (turns * 2 * Math.PI) / 4, pivot: [0, 0, 0] });
    expect(fitSpin(turning(0.9383), [0, 0, 0], size)).toBeNull();
    expect(fitSpin(turning(0.02), [0, 0, 0], size)).toBeNull();
    expect(fitSpin(turning(3), [0, 0, 0], size)).not.toBeNull();
  });

  it('allows a loop that ends one frame at 24 a second short of a whole turn', () => {
    const rate = (2 * Math.PI) / (4 + 1 / 24);
    const fit = fitSpin(spinSamples({ axis: [0, 0, 1], rate, pivot: [0, 0, 0] }), [0, 0, 0], size);
    expect(fit.rate).toBeCloseTo(rate, 5);
  });

  it('allows a slow turn no more than a quarter of a degree of unevenness', () => {
    const slow = (limit) =>
      spinSamples({
        axis: [0, 0, 1],
        rate: (2 * Math.PI) / 100,
        duration: 100,
        pivot: [0, 0, 0],
        wobble: (time) => limit * Math.sin((time * Math.PI) / 50),
      });
    expect(fitSpin(slow(SPIN_FIT.angle * 0.5), [0, 0, 0], size)).not.toBeNull();
    expect(fitSpin(slow(SPIN_FIT.angle * 2), [0, 0, 0], size)).toBeNull();
  });

  it('refuses a part that slides while it turns', () => {
    const samples = spinSamples({ axis: [0, 0, 1], rate: Math.PI / 2, pivot: [0, 0, 0] }).map(
      (sample) => ({
        ...sample,
        position: [0, 0, sample.time],
      })
    );
    expect(fitSpin(samples, [0, 0, 0], size)).toBeNull();
  });

  it('refuses a part that only slides', () => {
    const samples = spinSamples({ axis: [0, 0, 1], rate: 0, pivot: [0, 0, 0] }).map((sample) => ({
      ...sample,
      position: [sample.time, 0, 0],
    }));
    expect(fitSpin(samples, [0, 0, 0], size)).toBeNull();
  });

  it('refuses a turn whose axis wanders', () => {
    const samples = spinSamples({ axis: [0, 0, 1], rate: Math.PI / 2, pivot: [0, 0, 0] }).map(
      (sample) => ({
        ...sample,
        rotation: about([Math.sin(sample.time * 0.2), 0, Math.cos(sample.time * 0.2)], sample.time),
      })
    );
    expect(fitSpin(samples, [0, 0, 0], size)).toBeNull();
  });
});

describe('hullSpins', () => {
  const identity = [0, 0, 0, 1];
  const constant = (value) => ({ degree: 0, knots: [], controls: [value] });
  const still = { degree: 0, knots: [], controls: [] };
  const turning = (axis, turns, duration) => {
    const count = 48;
    return {
      degree: 1,
      knots: Array.from({ length: count + 1 }, (_, i) => (duration * i) / count),
      controls: Array.from({ length: count + 1 }, (_, i) =>
        about(axis, (2 * Math.PI * turns * i) / count)
      ),
    };
  };
  const bones = [
    { name: 'Root', parent: -1, position: [0, 0, 0], orientation: identity, layered: false },
    { name: 'Rotor', parent: 0, position: [5, 0, 0], orientation: identity, layered: false },
    { name: 'Blade', parent: 1, position: [0, 2, 0], orientation: identity, layered: false },
    { name: 'Fan', parent: 0, position: [-5, 0, 0], orientation: identity, layered: true },
  ];
  const track = (orientation, position = still) => ({ orientation, position, scaled: false });
  const base = {
    duration: 4,
    tracks: new Map([
      ['Root', track(still)],
      ['Rotor', track(turning([0, 0, 1], 1, 4), constant([5, 0, 0]))],
      ['Fan', track(turning([0, 1, 0], 1, 4))],
    ]),
  };

  it('turns a bone and the bones it carries about the same pivot, and leaves the rest still', () => {
    const { spins, refused } = hullSpins({ bones, base, layer: null, drawn: [0, 1, 2], size: 50 });
    expect(refused).toBeNull();
    expect(spins[0]).toBeNull();
    close(spins[1].pivot, [5, 0, 0], 3);
    close(spins[2].pivot, [5, 0, 0], 3);
    close(spins[1].axis, [0, 0, 1]);
    expect(spins[1].rate).toBeCloseTo(Math.PI / 2, 3);
    expect(spins[2].rate).toBeCloseTo(Math.PI / 2, 3);
  });

  it('takes a layered bone from the layer loop, with its own length', () => {
    const layer = { duration: 8, tracks: new Map([['Fan', track(turning([1, 0, 0], 1, 8))]]) };
    const { spins } = hullSpins({ bones, base, layer, drawn: [3], size: 50 });
    close(spins[3].axis, [1, 0, 0]);
    expect(spins[3].rate).toBeCloseTo(Math.PI / 4, 3);
  });

  it('keeps a layered bone on the base loop when no layer plays', () => {
    const { spins } = hullSpins({ bones, base, layer: null, drawn: [3], size: 50 });
    close(spins[3].axis, [0, 1, 0]);
  });

  it('holds still a turning bone that something is attached to, and the bones it carries', () => {
    const all = { bones, base, layer: null, drawn: [0, 1, 2, 3], size: 50 };
    const { spins, held } = hullSpins({ ...all, attached: [1] });
    expect(spins[1]).toBeNull();
    expect(spins[2]).toBeNull();
    expect(spins[3]).not.toBeNull();
    expect(held).toBe(2);
  });

  it('tells what each light follows: the turn of its bone, or nothing on a still or held bone', () => {
    const all = { bones, base, layer: null, drawn: [0, 1], size: 50 };
    const { follows, spins } = hullSpins({ ...all, lights: [0, 1, 2, 3, null] });
    expect(follows[0]).toBeNull();
    expect(follows[1]).toBe(spins[1]);
    close(follows[2].pivot, [5, 0, 0], 3);
    close(follows[3].axis, [0, 1, 0]);
    expect(follows[4]).toBeNull();
    const held = hullSpins({ ...all, lights: [1, 2, 3], attached: [2] });
    expect(held.follows).toEqual([null, null, held.follows[2]]);
    expect(held.follows[2]).not.toBeNull();
  });

  it('holds still the turning bone that carries the bone something is attached to', () => {
    const all = { bones, base, layer: null, drawn: [0, 1, 2, 3], size: 50 };
    const { spins, held } = hullSpins({ ...all, attached: [2] });
    expect(spins[1]).toBeNull();
    expect(spins[2]).toBeNull();
    expect(spins[3]).not.toBeNull();
    expect(held).toBe(2);
  });

  it('holds nothing for an attachment on a bone that does not move', () => {
    const all = { bones, base, layer: null, drawn: [0, 1, 2, 3], size: 50 };
    const { spins, held } = hullSpins({ ...all, attached: [0] });
    expect(spins[1]).not.toBeNull();
    expect(spins[3]).not.toBeNull();
    expect(held).toBe(0);
    expect(hullSpins(all).held).toBe(0);
  });

  it('holds nothing for an attachment on a bone whose curve never leaves its place', () => {
    const parked = { degree: 1, knots: [0, 4], controls: [identity, identity] };
    const loops = { duration: 4, tracks: new Map([...base.tracks, ['Root', track(parked)]]) };
    const all = { bones, base: loops, layer: null, drawn: [0, 1, 2, 3], size: 50 };
    const { spins, held } = hullSpins({ ...all, attached: [0] });
    expect(spins[1]).not.toBeNull();
    expect(held).toBe(0);
  });

  it('still refuses a hull whose attached bone moves another way', () => {
    const sliding = {
      degree: 1,
      knots: [0, 4],
      controls: [
        [0, 2, 0],
        [0, 9, 0],
      ],
    };
    const loops = {
      duration: 4,
      tracks: new Map([...base.tracks, ['Blade', track(still, sliding)]]),
    };
    expect(
      hullSpins({ bones, base: loops, layer: null, drawn: [2], size: 50, attached: [2] }).refused
    ).toMatch(/Blade/);
  });

  it('ignores a moving bone that owns no drawn vertex', () => {
    const sliding = {
      degree: 1,
      knots: [0, 4],
      controls: [
        [0, 2, 0],
        [0, 9, 0],
      ],
    };
    const loops = {
      duration: 4,
      tracks: new Map([...base.tracks, ['Blade', track(still, sliding)]]),
    };
    expect(
      hullSpins({ bones, base: loops, layer: null, drawn: [0, 1], size: 50 }).refused
    ).toBeNull();
    expect(hullSpins({ bones, base: loops, layer: null, drawn: [2], size: 50 }).refused).toMatch(
      /Blade/
    );
  });

  it('refuses a bone whose size is animated', () => {
    const loops = {
      duration: 4,
      tracks: new Map([...base.tracks, ['Rotor', { ...base.tracks.get('Rotor'), scaled: true }]]),
    };
    expect(hullSpins({ bones, base: loops, layer: null, drawn: [1], size: 50 }).refused).toMatch(
      /Rotor/
    );
  });

  it('refuses a bone carried by loops of two lengths', () => {
    const layer = { duration: 8, tracks: new Map([['Fan', track(turning([1, 0, 0], 1, 8))]]) };
    const nested = [...bones, { ...bones[2], name: 'Tip', parent: 3 }];
    const loops = {
      duration: 4,
      tracks: new Map([...base.tracks, ['Tip', track(turning([1, 0, 0], 1, 4))]]),
    };
    expect(hullSpins({ bones: nested, base: loops, layer, drawn: [4], size: 50 }).refused).toMatch(
      /Tip/
    );
  });

  it('measures a turn from the idle pose, so a parent held away from its bind pose changes nothing', () => {
    const held = {
      duration: 4,
      tracks: new Map([...base.tracks, ['Root', track(constant(about([1, 0, 0], 1)))]]),
    };
    const { spins } = hullSpins({ bones, base: held, layer: null, drawn: [1], size: 50 });
    close(spins[1].axis, [0, 0, 1]);
    close(spins[1].pivot, [5, 0, 0], 3);
  });
});

describe('turningParts', () => {
  const identity = [0, 0, 0, 1];
  const up = [0, 0, 1];
  const parked = { degree: 0, knots: [], controls: [] };
  const turn = (axis) => ({
    degree: 1,
    knots: Array.from({ length: 49 }, (_, i) => i / 12),
    controls: Array.from({ length: 49 }, (_, i) => about(axis, (2 * Math.PI * i) / 48)),
  });
  const rotors = (count) =>
    Array.from({ length: count }, (_, i) => ({
      name: `Rotor${i}`,
      parent: 0,
      position: [i + 1, 0, 0],
      orientation: identity,
      layered: false,
    }));
  const hull = (count, shownAt = null) => {
    const bones = [
      { name: 'Root', parent: -1, position: [0, 0, 0], orientation: identity, layered: false },
      ...rotors(count),
    ];
    const places = bones.map((_, i) => i);
    const xs = shownAt ?? places;
    return {
      bones,
      bindings: bones.map((bone) => bone.name),
      vertexBindings: places,
      mesh: {
        size: 50,
        vertices: places.map((x) => ({ position: [x, 0, 0], normal: up, uv: [0, 0] })),
        parts: new Map([[0, [places]]]),
      },
      shown: () => ({
        origin: [0, 0, 0],
        step: 0.5,
        vertices: xs.length,
        vertexData: Float32Array.from(xs.flatMap((x) => [x, 0, 0, ...up, 0, 0])),
      }),
      base: {
        duration: 4,
        tracks: new Map(
          bones.slice(1).map((bone) => [
            bone.name,
            {
              orientation: turn([0, 0, 1]),
              position: { degree: 0, knots: [], controls: [bone.position] },
              scaled: false,
            },
          ])
        ),
      },
      layer: null,
    };
  };

  it('gives the entry of a hull whose parts turn, and nothing else', () => {
    const found = turningParts(hull(2));
    expect(found).toEqual({ entry: found.entry, refused: null, problem: null, held: 0 });
    expect(found.entry.bones).toHaveLength(2);
    expect(found.entry.vertices).toEqual([0, 1, 1, 1, 2, 1]);
  });

  it('has the same shape when nothing turns', () => {
    const still = hull(2);
    still.base.tracks = new Map([['Root', { orientation: parked, position: parked }]]);
    expect(turningParts(still)).toEqual({ entry: null, refused: null, problem: null, held: 0 });
  });

  it('tells the hull whose parts move another way', () => {
    const sliding = hull(2);
    sliding.base.tracks.get('Rotor0').scaled = true;
    expect(turningParts(sliding)).toEqual({
      entry: null,
      refused: 'Rotor0 changes size',
      problem: null,
      held: 0,
    });
  });

  it('names the problem of vertices on bones the skeleton does not have', () => {
    const problem = 'its vertices name bones its skeleton does not have';
    expect(turningParts({ ...hull(2), bindings: ['Root', 'Rotor0', 'Gone'] }).problem).toBe(
      problem
    );
    expect(turningParts({ ...hull(2), vertexBindings: [0, 1] }).problem).toBe(problem);
    expect(turningParts({ ...hull(2), vertexBindings: [0, 1, 7] }).problem).toBe(problem);
  });

  it('names the problem of shown vertices its mesh lacks, even when no turning one is left', () => {
    const problem = '1 shown vertices are not in its mesh';
    expect(turningParts(hull(2, [0, 1, 2, 9]))).toEqual({
      entry: null,
      refused: null,
      problem,
      held: 0,
    });
    expect(turningParts(hull(2, [0, 9])).problem).toBe(problem);
  });

  it('keeps the count of held bones beside a problem', () => {
    const found = turningParts({ ...hull(2, [0, 1, 2, 9]), attached: [2] });
    expect(found.problem).toBe('1 shown vertices are not in its mesh');
    expect(found.held).toBe(1);
  });

  it('holds the bones of the engine vertices', () => {
    const found = turningParts({ ...hull(2), engineVertices: [1] });
    expect(found.held).toBe(1);
    expect(found.entry.bones).toHaveLength(1);
  });

  it('names the problem of more turning bones than the shaders hold', () => {
    expect(turningParts(hull(MAX_SPINS + 1))).toEqual({
      entry: null,
      refused: null,
      problem: `${MAX_SPINS + 1} turning bones, more than ${MAX_SPINS}`,
      held: 0,
    });
    expect(turningParts(hull(MAX_SPINS)).entry.bones).toHaveLength(MAX_SPINS);
  });

  it('refuses a skeleton that lists a bone before the bone that carries it', () => {
    const tangled = hull(2);
    tangled.bones[1].parent = 2;
    expect(() => turningParts(tangled)).toThrow('Rotor0 comes before the bone that carries it');
    tangled.bones[1].parent = 1;
    expect(() => turningParts(tangled)).toThrow('Rotor0 comes before the bone that carries it');
  });
});

describe('controllerLoops', () => {
  const controller = (strings) => {
    const body = Buffer.from(strings.join('\0') + '\0', 'latin1');
    const file = Buffer.alloc(14 + body.length + 6);
    file.writeUInt32LE(2 + body.length, 8);
    body.copy(file, 14);
    file.writeUInt32LE(2, 14 + body.length);
    return file;
  };

  it('names the idle loop a controller plays, and the layer loop it plays on the layer mask', () => {
    expect(
      controllerLoops(controller(['Tr2Controller', 'Tr2ActionPlayMeshAnimation', 'NormalLoop']))
    ).toEqual({ base: 'NormalLoop', layer: null, stance: false });
    expect(
      controllerLoops(
        controller(['Tr2ActionPlayMeshAnimation', 'animation', 'Layer1Loop', 'TrackMaskLayer1'])
      )
    ).toEqual({ base: null, layer: 'Layer1Loop', stance: false });
  });

  it('sees a stance controller only when it plays every mode and every change between them', () => {
    const stance = ['Tr2ActionPlayMeshAnimation', 'TrackMaskStance'];
    const clips = STANCE_CLIPS.map(({ name }) => name);
    expect(controllerLoops(controller([...stance, ...clips])).stance).toBe(true);
    expect(controllerLoops(controller([...stance, ...clips.slice(1)])).stance).toBe(false);
    expect(STANCE_CLIPS.map(({ key }) => key)).toEqual(CLIENT_CLIPS);
    expect(clips).toContain('Defensive2Speed');
    expect(clips).toContain('SniperModeLoop');
  });

  it('names nothing for a controller that plays no mesh animation', () => {
    expect(
      controllerLoops(controller(['Tr2Controller', 'Tr2ActionPlaySound', 'NormalLoop']))
    ).toEqual({ base: null, layer: null, stance: false });
  });
});

describe('vertexBones', () => {
  const shown = (rows) => ({
    origin: [0, 0, 0],
    step: 0.5,
    vertices: rows.length,
    vertexData: Float32Array.from(rows.flat()),
  });
  const up = [0, 0, 1];

  it('gives each shown vertex the bone of the source vertex at its place', () => {
    const source = [
      { position: [0, 0, 0], normal: up, uv: [0, 0], bone: 0 },
      { position: [1.02, 0, 0], normal: up, uv: [0, 0], bone: 2 },
      { position: [1.0, 0, 0], normal: up, uv: [0.5, 0], bone: 2 },
    ];
    const found = vertexBones(
      source,
      shown([
        [1, 0, 0, ...up, 0, 0],
        [0, 0, 0, ...up, 0, 0],
      ])
    );
    expect([...found.bones]).toEqual([2, 0]);
    expect(found.unclear).toBe(0);
    expect(found.missing).toBe(0);
  });

  it('tells two bones at one place apart by normal and uv', () => {
    const source = [
      { position: [1, 0, 0], normal: up, uv: [0.25, 0.5], bone: 0 },
      { position: [1, 0, 0], normal: [1, 0, 0], uv: [0.75, 0.5], bone: 1 },
    ];
    const found = vertexBones(
      source,
      shown([
        [1, 0, 0, 0.99, 0.01, 0, 0.75, 0.5],
        [1, 0, 0, 0.01, 0, 0.99, 0.25, 0.5],
      ])
    );
    expect([...found.bones]).toEqual([1, 0]);
    expect(found.unclear).toBe(0);
  });

  it('counts a vertex two bones share in every way, and one with no source', () => {
    const source = [
      { position: [1, 0, 0], normal: up, uv: [0, 0], bone: 0 },
      { position: [1, 0, 0], normal: up, uv: [0, 0], bone: 1 },
    ];
    const found = vertexBones(
      source,
      shown([
        [1, 0, 0, ...up, 0, 0],
        [3, 0, 0, ...up, 0, 0],
      ])
    );
    expect(found.unclear).toBe(1);
    expect(found.missing).toBe(1);
  });
});

describe('vertexBones settling a vertex two bones share', () => {
  const up = [0, 0, 1];
  const at = (x, bone) => ({ position: [x, 0, 0], normal: up, uv: [0, 0], bone });
  const source = [at(0, 1), at(1, 1), at(1, 2), at(2, 2), at(3, 2)];
  const shown = (indices) => ({
    origin: [0, 0, 0],
    step: 0.5,
    vertices: 4,
    vertexData: Float32Array.from([0, 1, 2, 3].flatMap((x) => [x, 0, 0, ...up, 0, 0])),
    indices,
  });

  it('leaves it unclear unless asked to settle', () => {
    expect(vertexBones(source, shown([1, 2, 3])).unclear).toBe(1);
  });

  it('gives it to the bone the rest of its triangles are on', () => {
    const found = vertexBones(source, shown([1, 2, 3]), true);
    expect([...found.bones]).toEqual([1, 2, 2, 2]);
    expect(found).toMatchObject({ unclear: 0, shared: 0 });
    expect([...vertexBones(source, shown([0, 1, 0]), true).bones]).toEqual([1, 1, 2, 2]);
  });

  it('gives one that triangles of both bones use to the bone with more of them, and counts it', () => {
    const found = vertexBones(source, shown([1, 2, 3, 0, 1, 2]), true);
    expect([...found.bones]).toEqual([1, 2, 2, 2]);
    expect(found).toMatchObject({ unclear: 0, shared: 1 });
  });

  it('leaves it unclear when no triangle tells', () => {
    expect(vertexBones(source, shown([0, 2, 3]), true).unclear).toBe(1);
    expect(vertexBones(source, { ...shown([]), indices: undefined }, true).unclear).toBe(1);
  });
});

describe('a pose with a size', () => {
  const quarter = about([0, 0, 1], Math.PI / 2);

  it('places what a sized bone carries further out, and undoes itself', () => {
    const outer = { rotation: quarter, position: [1, 0, 0], size: 2 };
    const inner = { rotation: [0, 0, 0, 1], position: [3, 0, 0], size: 1.5 };
    const both = compose(outer, inner);
    close(both.position, [1, 6, 0]);
    expect(both.size).toBe(3);
    const back = compose(inverse(outer), outer);
    close(back.position, [0, 0, 0]);
    expect(back.size).toBeCloseTo(1, 12);
  });

  it('reads one size from an even scale, and refuses a stretch or a shear', () => {
    expect(sizeOf(undefined, 'A')).toBe(1);
    expect(sizeOf(null, 'A')).toBe(1);
    expect(sizeOf([2, 0, 0, 0, 2, 0, 0, 0, 2], 'A')).toBe(2);
    expect(() => sizeOf([2, 0, 0, 0, 1, 0, 0, 0, 2], 'Arm')).toThrow(
      'the bone Arm is stretched unevenly'
    );
    expect(() => sizeOf([1, 0.1, 0, 0, 1, 0, 0, 0, 1], 'Arm')).toThrow(/Arm/);
  });

  it('is carried by a skeleton only when asked for', () => {
    const bones = [
      {
        name: 'Root',
        parent: -1,
        position: [0, 0, 0],
        orientation: [0, 0, 0, 1],
        scaleShear: [2, 0, 0, 0, 2, 0, 0, 0, 2],
      },
      { name: 'Arm', parent: 0, position: [1, 0, 0], orientation: [0, 0, 0, 1] },
    ];
    const sized = skeletonPoses({ bones, base: null, layer: null, sized: true });
    const plain = skeletonPoses({ bones, base: null, layer: null });
    close(sized.bind(sized.chainOf(1)).position, [2, 0, 0]);
    expect(sized.bind(sized.chainOf(1)).size).toBe(2);
    close(plain.bind(plain.chainOf(1)).position, [1, 0, 0]);
    expect(plain.bind(plain.chainOf(1)).size).toBe(1);
  });
});

describe('spinEntry', () => {
  const up = [0, 0, 1];
  const spin = (x) => ({ pivot: [x, 0, 0.123456], axis: [0, 0, 1], rate: 0.5 });
  const source = [
    { position: [0, 0, 0], normal: up, uv: [0, 0], bone: 0 },
    { position: [1, 0, 0], normal: up, uv: [0, 0], bone: 2 },
    { position: [2, 0, 0], normal: up, uv: [0, 0], bone: 3 },
  ];
  const shown = (xs) => ({
    origin: [0, 0, 0],
    step: 0.5,
    vertices: xs.length,
    vertexData: Float32Array.from(xs.flatMap((x) => [x, 0, 0, ...up, 0, 0])),
  });

  it('numbers the turning bones from 1, one for bones that turn as one, and rounds them', () => {
    const { entry } = spinEntry([null, spin(9), spin(4), spin(4)], source, shown([0, 1, 2, 0]));
    expect(entry).toEqual({ bones: [[4, 0, 0.1235, 0, 0, 1, 0.5]], vertices: [0, 1, 1, 2, 0, 1] });
  });

  it('lists what each light follows as runs, and keeps a turn only a light follows', () => {
    const spins = [null, spin(9), spin(4), spin(4)];
    const { entry } = spinEntry(spins, source, shown([0, 1]), [null, spin(4), spin(4), spin(9)]);
    expect(entry.bones).toEqual([
      [9, 0, 0.1235, 0, 0, 1, 0.5],
      [4, 0, 0.1235, 0, 0, 1, 0.5],
    ]);
    expect(entry.vertices).toEqual([0, 1, 2, 1]);
    expect(entry.lights).toEqual([0, 1, 2, 2, 1, 1]);
  });

  it('lists no lights when none follows a turn', () => {
    const { entry } = spinEntry([null, null, spin(4), null], source, shown([0, 1]), [null, null]);
    expect(entry).toEqual({ bones: [[4, 0, 0.1235, 0, 0, 1, 0.5]], vertices: [0, 1, 1, 1] });
  });

  it('has no entry when no shown vertex turns', () => {
    expect(spinEntry([null, null, null, spin(4)], source, shown([0, 1])).entry).toBeNull();
  });
});
