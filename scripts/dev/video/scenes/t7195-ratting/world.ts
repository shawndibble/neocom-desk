import type { Page } from '@playwright/test';
import { ARDEN } from '../../world/cast';
import { openScene, type Scene, type SceneOptions } from '../../world/scene';
import { walletBooks } from '../../world/wallet';
import { installSde } from '../b17-wallet-journal/world';
import { AT, rattingRows } from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };

export type ShotWidget = {
  size: 'S' | 'M' | 'L' | 'F';
  view: 'number' | 'chart' | 'table';
  range?: 7 | 30 | 90;
  columns?: string[];
};

export const layoutRow = (widgets: readonly ShotWidget[]) => ({
  key: 'overviewLayout',
  value: {
    version: 1,
    widgets: widgets.map((widget, index) => ({
      id: `r${index}`,
      kind: 'ratting',
      scope: 'header',
      ...widget,
    })),
  },
});

function journalFor(withBounties: boolean) {
  const base = walletBooks(ARDEN.id).journal.filter((row) => row.ref_type !== 'bounty_prizes');
  return withBounties ? [...base, ...rattingRows(ARDEN.id)] : base;
}

let bounties = true;

export const setBounties = (on: boolean): void => {
  bounties = on;
};

async function install(page: Page): Promise<void> {
  await installSde(page);
  await page.route('https://esi.evetech.net/**', async (route) => {
    const path = new URL(route.request().url()).pathname
      .replace(/^\/(latest|dev|v\d+)\//, '/')
      .replace(/\/$/, '');
    if (route.request().method() !== 'GET') return route.fallback();
    if (path !== `/characters/${ARDEN.id}/wallet/journal`) return route.fallback();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { ...ACAO, 'x-pages': '1' },
      body: JSON.stringify(journalFor(bounties)),
    });
  });
}

const SCENE: Scene = { at: AT, active: 'arden', overview: [], warm: false, install };

export function openRatting(
  page: Page,
  path: string,
  widgets: readonly ShotWidget[],
  options: SceneOptions = {}
): Promise<void> {
  return openScene(page, path, SCENE, {
    ...options,
    settings: [layoutRow(widgets), ...(options.settings ?? [])],
  });
}
