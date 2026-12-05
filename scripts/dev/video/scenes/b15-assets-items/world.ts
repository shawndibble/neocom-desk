import type { Page } from '@playwright/test';
import { assetNames, characterAssets } from '../../world/assets';
import { CAST_IDS } from '../../world/cast';
import { openWorld, type WorldOptions } from '../../world/world';
import { MIRA_DRAKE, MIRA_DRAKE_NAME, extraAssets } from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };

export async function installExtraAssets(page: Page): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const match = /^\/characters\/(\d+)\/assets(\/names)?\/?$/.exec(path);
    if (!match || !CAST_IDS.includes(Number(match[1]))) return route.fallback();
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { ...ACAO, 'x-pages': '1' },
        body: JSON.stringify(body),
      });
    const characterId = Number(match[1]);
    if (!match[2] && route.request().method() === 'GET')
      return json([...characterAssets(characterId), ...extraAssets(characterId)]);
    if (match[2] && route.request().method() === 'POST') {
      const ids = route.request().postDataJSON() as number[];
      return json([
        ...assetNames(ids),
        ...(ids.includes(MIRA_DRAKE) ? [{ item_id: MIRA_DRAKE, name: MIRA_DRAKE_NAME }] : []),
      ]);
    }
    return route.fallback();
  });
}

export async function openB15(page: Page, path: string, options: WorldOptions = {}): Promise<void> {
  await openWorld(page, path, { ...options, before: installExtraAssets });
}
