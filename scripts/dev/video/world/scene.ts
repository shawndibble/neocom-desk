import type { Page } from '@playwright/test';
import type { SeededWidget } from '../../../../e2e/support/authSeed';
import { setWorldNow } from './clock';
import { openWorld, type WorldOptions } from './world';

export interface SceneSetting {
  key: string;
  value: unknown;
}

export interface Scene {
  at: number;
  active?: WorldOptions['active'];
  location?: { systemId: number; stationId: number | null };
  overview?: readonly SeededWidget[] | false;
  settings?: readonly SceneSetting[];
  warm?: boolean;
  install?: (page: Page) => Promise<void>;
  openAt?: string;
  afterOpen?: (page: Page, path: string) => Promise<void>;
}

export interface SceneOptions {
  active?: WorldOptions['active'];
  overview?: readonly SeededWidget[] | false;
  settings?: readonly SceneSetting[];
  warm?: boolean;
  before?: (page: Page) => Promise<void>;
  scopes?: readonly string[];
}

export function composeScene(
  scene: Scene,
  options: SceneOptions
): { at: number; world: WorldOptions } {
  return {
    at: scene.at,
    world: {
      active: options.active ?? scene.active,
      systemId: scene.location?.systemId,
      stationId: scene.location?.stationId,
      overview: options.overview === undefined ? scene.overview : options.overview,
      settings: [...(scene.settings ?? []), ...(options.settings ?? [])],
      warm: options.warm ?? scene.warm ?? false,
      scopes: options.scopes,
      before: async (page) => {
        await scene.install?.(page);
        await options.before?.(page);
      },
    },
  };
}

export async function openScene(
  page: Page,
  path: string,
  scene: Scene,
  options: SceneOptions = {}
): Promise<void> {
  const { at, world } = composeScene(scene, options);
  setWorldNow(at);
  await page.clock.install({ time: at });
  await openWorld(page, scene.openAt ?? path, world);
  if (scene.afterOpen) await scene.afterOpen(page, path);
}
