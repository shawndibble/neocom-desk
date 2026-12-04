import type { Page } from '@playwright/test';
import { describe, expect, it } from 'vitest';
import { composeScene, type Scene } from './scene';

const AT = Date.UTC(2026, 11, 3, 20, 0, 0);
const page = {} as Page;

const scene = (extra: Partial<Scene> = {}): Scene => ({
  at: AT,
  location: { systemId: 30_001_376, stationId: 60_003_832 },
  settings: [{ key: 'a', value: 1 }],
  ...extra,
});

describe('composeScene', () => {
  it('carries the scene time and location into the world options', () => {
    const { at, world } = composeScene(scene(), {});
    expect(at).toBe(AT);
    expect(world.at).toBe(AT);
    expect(world.systemId).toBe(30_001_376);
    expect(world.stationId).toBe(60_003_832);
  });

  it('puts the scene settings first so a caller can override them', () => {
    const { world } = composeScene(scene(), { settings: [{ key: 'a', value: 2 }] });
    expect(world.settings).toEqual([
      { key: 'a', value: 1 },
      { key: 'a', value: 2 },
    ]);
  });

  it('installs the scene routes before the caller routes', async () => {
    const calls: string[] = [];
    const { world } = composeScene(scene({ install: async () => void calls.push('scene') }), {
      before: async () => void calls.push('caller'),
    });
    await world.before?.(page);
    expect(calls).toEqual(['scene', 'caller']);
  });

  it('lets the caller replace the overview and warm flag, defaulting warm to off', () => {
    const board = [{ kind: 'training', size: 'M' }] as const;
    expect(composeScene(scene(), {}).world.warm).toBe(false);
    expect(composeScene(scene({ warm: true }), {}).world.warm).toBe(true);
    expect(composeScene(scene({ warm: true }), { warm: false }).world.warm).toBe(false);
    expect(composeScene(scene({ overview: false }), { overview: board }).world.overview).toBe(
      board
    );
    expect(composeScene(scene({ overview: false }), {}).world.overview).toBe(false);
  });

  it('uses the scene active pilot unless the caller names one', () => {
    expect(composeScene(scene({ active: 'mira' }), {}).world.active).toBe('mira');
    expect(composeScene(scene({ active: 'mira' }), { active: 'tobin' }).world.active).toBe('tobin');
  });

  it('works with no settings or install at all', async () => {
    const { world } = composeScene({ at: AT }, {});
    expect(world.settings).toEqual([]);
    await expect(world.before?.(page)).resolves.toBeUndefined();
  });
});
