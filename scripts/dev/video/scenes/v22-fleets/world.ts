import type { Page } from '@playwright/test';
import { ARDEN } from '../../world/cast';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import { installFleetEsi, installRecentLosses, seedFleets } from '../../../sandbox/fleetSeed';

export const SCENE_AT = Date.parse('2026-12-20T17:00:00Z');

export const scene: Scene = {
  at: SCENE_AT,
  active: ARDEN,
  warm: false,
  install: async (page: Page) => {
    await installFleetEsi(page);
    await installRecentLosses(page);
  },
  afterOpen: async (page: Page) => {
    await seedFleets(page);
  },
};

export const openV22 = (page: Page, path: string, options: SceneOptions = {}) =>
  openScene(page, path, scene, options);
