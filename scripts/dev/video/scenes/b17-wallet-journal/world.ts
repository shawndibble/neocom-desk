import type { Page } from '@playwright/test';
import { ARDEN } from '../../world/cast';
import { walletBooks } from '../../world/wallet';
import { openWorld, type WorldOptions } from '../../world/world';
import { BOUNTY_REASONS, CONTRACT_PAYMENT_ID, PIRATE_TYPES } from './data';

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };

function arrangedJournal() {
  let bounty = 0;
  let converted = false;
  return walletBooks(ARDEN.id).journal.map((entry) => {
    if (entry.ref_type === 'bounty_prizes') {
      const reason = BOUNTY_REASONS[bounty % BOUNTY_REASONS.length];
      bounty += 1;
      return { ...entry, reason };
    }
    if (!converted && entry.ref_type === 'agent_mission_time_bonus_reward') {
      converted = true;
      return {
        ...entry,
        ref_type: 'contract_price',
        description: 'Contract price payment',
        context_id: CONTRACT_PAYMENT_ID,
        context_id_type: 'contract_id',
      };
    }
    return entry;
  });
}

export async function installSde(page: Page): Promise<void> {
  await page.route('https://sde.evetech.net/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    const reply = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(body),
      });
    if (pathname === '/tranquility/latest/') return reply({ release: '20261101T000000Z' });
    const match = /^\/tranquility\/[^/]+\/(\w+)\/(\d+)\.json$/.exec(pathname);
    const pirate = match && PIRATE_TYPES.find((p) => p.id === Number(match[2]));
    if (!match || !pirate) return route.fallback();
    if (match[1] === 'types')
      return reply({
        typeID: pirate.id,
        name: { en: pirate.name },
        description: { en: '' },
        groupID: pirate.groupId,
        published: true,
      });
    if (match[1] === 'typeDogma')
      return reply({ typeID: pirate.id, dogmaAttributes: [], dogmaEffects: [] });
    return route.fallback();
  });
}

async function installB17(page: Page): Promise<void> {
  await installSde(page);
  await page.route('https://esi.evetech.net/**', async (route) => {
    const path = new URL(route.request().url()).pathname
      .replace(/^\/(latest|dev|v\d+)\//, '/')
      .replace(/\/$/, '');
    if (route.request().method() !== 'GET') return route.fallback();
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { ...ACAO, 'x-pages': '1' },
        body: JSON.stringify(body),
      });
    if (path === `/characters/${ARDEN.id}/wallet/journal`) return json(arrangedJournal());
    return route.fallback();
  });
}

export async function openB17(page: Page, path: string, options: WorldOptions = {}): Promise<void> {
  await openWorld(page, path, { ...options, before: installB17 });
}
