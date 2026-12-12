import { describe, expect, it, vi } from 'vitest';
import { poseBeforeSkin } from './show';
import type { IdlePose } from './skin';

const idle: IdlePose = { moves: null, spins: null, lights: [], engines: [], cones: [] };

function fake(skinned = false) {
  const scene = { skinned, setPose: vi.fn(() => 1.5) };
  return { scene, posed: vi.fn() };
}

describe('poseBeforeSkin', () => {
  it('poses the hologram and hands on how far it reaches', async () => {
    const { scene, posed } = fake();
    await poseBeforeSkin(Promise.resolve(idle), new AbortController().signal, scene, posed);
    expect(scene.setPose).toHaveBeenCalledWith(idle);
    expect(posed).toHaveBeenCalledWith(1.5);
  });

  it('leaves a ship alone that has its skin already', async () => {
    const { scene, posed } = fake(true);
    await poseBeforeSkin(Promise.resolve(idle), new AbortController().signal, scene, posed);
    expect(scene.setPose).not.toHaveBeenCalled();
    expect(posed).not.toHaveBeenCalled();
  });

  it('leaves a ship alone whose skin arrives while the pose loads', async () => {
    const { scene, posed } = fake();
    const arrivals: ((idle: IdlePose) => void)[] = [];
    const loading = new Promise<IdlePose>((resolve) => arrivals.push(resolve));
    const waiting = poseBeforeSkin(loading, new AbortController().signal, scene, posed);
    scene.skinned = true;
    arrivals[0]!(idle);
    await waiting;
    expect(scene.setPose).not.toHaveBeenCalled();
  });

  it('does nothing once the ship is torn down, or for a type with no pose', async () => {
    const { scene, posed } = fake();
    const stopped = new AbortController();
    stopped.abort();
    await poseBeforeSkin(Promise.resolve(idle), stopped.signal, scene, posed);
    await poseBeforeSkin(Promise.resolve(null), new AbortController().signal, scene, posed);
    expect(scene.setPose).not.toHaveBeenCalled();
  });

  it('keeps the bind pose when the pose cannot be loaded', async () => {
    const { scene, posed } = fake();
    await expect(
      poseBeforeSkin(
        Promise.reject(new Error('offline')),
        new AbortController().signal,
        scene,
        posed
      )
    ).resolves.toBeUndefined();
    expect(posed).not.toHaveBeenCalled();
  });
});
