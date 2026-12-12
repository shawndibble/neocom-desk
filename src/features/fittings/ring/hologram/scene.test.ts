import { describe, expect, it, vi } from 'vitest';
import type { Files } from './load';
import type { MoveEntry } from './moves';
import { createScene } from './scene';
import { STANCE_CLIPS } from './stances';

function fakeGl() {
  const calls = new Map<string, ReturnType<typeof vi.fn>>();
  const gl = new Proxy(
    {},
    {
      get: (_, name: string) => {
        if (name.toUpperCase() === name) return name.length;
        if (!calls.has(name))
          calls.set(
            name,
            vi.fn(() => ({}))
          );
        return calls.get(name);
      },
    }
  ) as unknown as WebGL2RenderingContext;
  return { gl, called: (name: string) => calls.get(name)?.mock.calls ?? [] };
}

const corners = [
  [0, 0, 0],
  [2, 0, 0],
  [0, 2, 0],
  [2, 0, 0],
  [3, 0, 0],
  [2, 1, 0],
];
const hull = {
  vertexData: Float32Array.from(corners.flatMap((corner) => [...corner, 0, 0, 1, 0, 0])),
  indices: Uint32Array.of(0, 1, 2, 3, 4, 5),
  vertices: 6,
  parts: [{ triangles: 2 }],
  origin: [0, 0, 0],
  centre: [0, 0, 0],
  size: 2,
  radius: 3,
};
const files = { hull, whole: hull, normalMaps: [], nebula: [], grid: {} } as unknown as Files;
const HALF = Math.SQRT1_2;
const arm = [2, 0, 0, 2, 60, 2, 0, 0, 0, 0, 1, 60, 0, 0, HALF, HALF, 0, 0, 0, 0];
const moves: MoveEntry = { unit: 0.01, bones: [arm], vertices: [0, 3, 1, 3] };
const idle = { moves, spins: null, lights: [], engines: [], cones: [] };

describe('createScene setPose', () => {
  it('poses the hologram and gives how far the posed hull reaches', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    expect(scene.skinned).toBe(false);
    expect(
      scene.setPose({ moves: null, spins: null, lights: [], engines: [], cones: [] })
    ).toBeCloseTo(1.5, 6);
    expect(called('disableVertexAttribArray')).toEqual([[3]]);
    const posed = called('uniform4fv').length;
    expect(scene.setPose(idle)).toBeCloseTo(1.5, 6);
    expect(called('enableVertexAttribArray').at(-1)).toEqual([3]);
    expect(called('uniform4fv').length).toBeGreaterThan(posed);
  });

  it('reaches as far as a carried turn swings a part', () => {
    const { gl } = fakeGl();
    const small = [[2, 0, 0], [2.1, 0, 0], [2, 0.1, 0], ...corners.slice(3)];
    const tight = {
      ...hull,
      vertexData: Float32Array.from(small.flatMap((corner) => [...corner, 0, 0, 1, 0, 0])),
      centre: [4, 0, 0],
      radius: 1,
    };
    const off = { ...files, hull: tight, whole: tight } as unknown as Files;
    const carried = { ...idle, moves: { ...moves, carries: [1, 0, 0, 1, Math.PI / 2] } };
    expect(createScene(gl, off).setPose(idle)).toBeCloseTo(
      Math.hypot(2 + Math.sin(Math.PI / 3), 0.5) / 2,
      4
    );
    expect(createScene(gl, off).setPose(carried)).toBeCloseTo(1.5, 4);
  });

  it('unpacks one pose once, and puts it back in its first pose when asked again', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    const reach = scene.setPose(idle);
    const buffered = called('bufferData').length;
    const posed = called('uniform4fv').length;
    expect(scene.setPose({ ...idle })).toBe(reach);
    expect(called('bufferData')).toHaveLength(buffered);
    expect(called('uniform4fv').length).toBeGreaterThan(posed);
    scene.setPose({ ...idle, moves: { ...moves } });
    expect(called('bufferData').length).toBeGreaterThan(buffered);
  });

  it('plays a mode change on the parts the stance file names, and settles in the new mode', () => {
    const { gl, called } = fakeGl();
    const scene = createScene(gl, files);
    const still = [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0];
    const stances = Object.fromEntries([
      ['bones', [1]],
      ...STANCE_CLIPS.map((clip) => [clip, [clip.includes('>') ? arm : still]]),
    ]);
    expect(scene.setStances(stances)).toBeNull();
    const reach = scene.setPose(idle);
    expect(scene.setStances(stances)).toBeCloseTo(reach, 6);
    scene.setStance('propulsion', true, 10);
    expect(scene.shifting(11)).toBe(true);
    const posed = called('uniform4fv').length;
    scene.draw({ position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, 11);
    expect(called('uniform4fv').length).toBeGreaterThan(posed);
    scene.draw({ position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, 12);
    expect(scene.shifting(12)).toBe(false);
    const settled = called('uniform4fv').length;
    scene.draw({ position: [0, 0, 5], view: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, 13);
    expect(called('uniform4fv').length - settled).toBeLessThan(settled - posed);
  });
});
