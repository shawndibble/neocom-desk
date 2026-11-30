/** C5b: a Caldari-side mission runner's standings for Arden (90000001), as ESI reports them (base). */
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { portraitSvg } from '../portraits';
import * as social from '../../../sandbox/socialEsi';

type Entry = { from_id: number; from_type: 'faction' | 'npc_corp' | 'agent'; standing: number };
export const CALDARI_NAVY = 1000035;
export const STANDINGS: Entry[] = [
  { from_id: 500001, from_type: 'faction', standing: 3.4 },
  { from_id: 500010, from_type: 'faction', standing: -3.8 },
  { from_id: 500003, from_type: 'faction', standing: -0.9 },
  { from_id: 1000035, from_type: 'npc_corp', standing: 3.6 },
  { from_id: 1000020, from_type: 'npc_corp', standing: 5.2 },
  { from_id: 1000019, from_type: 'npc_corp', standing: 4.1 },
  { from_id: 1000010, from_type: 'npc_corp', standing: 2.6 },
  { from_id: 1000025, from_type: 'npc_corp', standing: 1.8 },
  { from_id: 1000167, from_type: 'npc_corp', standing: 6.4 },
  { from_id: 1000127, from_type: 'npc_corp', standing: -2.4 },
  { from_id: 3012027, from_type: 'agent', standing: 4.3 },
  { from_id: 3016829, from_type: 'agent', standing: 2.2 },
  { from_id: 3016851, from_type: 'agent', standing: 3.1 },
  { from_id: 3016836, from_type: 'agent', standing: 1.4 },
];

export async function installC5bStandings(page: Page) {
  await page.route(/esi\.evetech\.net\/.*characters\/90000001\/standings/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(STANDINGS),
    })
  );
}

export async function installUniqueContacts(page: Page) {
  const seen = new Set<number>();
  const unique = social.contacts().filter((c) => (seen.has(c.contact_id) ? false : (seen.add(c.contact_id), true)));
  await page.route(/esi\.evetech\.net\/.*characters\/90000001\/contacts(\?|$)/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
      body: JSON.stringify(unique),
    })
  );
}

const pub = (file: string) => JSON.parse(readFileSync(new URL(`../../../../../public/data/${file}`, import.meta.url), 'utf8'));
export async function installNpcNames(page: Page) {
  const names = new Map<number, { name: string; category: string }>();
  const npc = pub('npcCorporations.json') as { factions: { id: number; name: string }[]; corporations: { id: number; name: string }[] };
  for (const f of npc.factions) names.set(f.id, { name: f.name, category: 'faction' });
  for (const c of npc.corporations) names.set(c.id, { name: c.name, category: 'corporation' });
  for (const a of pub('agents.json').agents as [number, string][]) names.set(a[0], { name: a[1], category: 'character' });
  await page.route(/esi\.evetech\.net\/.*universe\/names/, (route) => {
    const ids = JSON.parse(route.request().postData() ?? '[]') as number[];
    if (ids.length === 0 || !ids.every((id) => STANDINGS.some((s) => s.from_id === id) || names.has(id) && id >= 500000 && id < 4_000_000)) return route.fallback();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(ids.map((id) => ({ id, ...names.get(id)! }))),
    });
  });
}

export async function installNpcPublicInfo(page: Page) {
  const npc = pub('npcCorporations.json') as { corporations: { id: number; name: string; ticker: string; factionId?: number; hqStationId?: number }[]; factions: { id: number; name: string }[] };
  const byId = new Map(npc.corporations.map((c) => [c.id, c]));
  const factionName = new Map(npc.factions.map((f) => [f.id, f.name]));
  await page.route(/esi\.evetech\.net\/(.*\/)?corporations\/(\d+)\/?(\?.*)?$/, (route) => {
    const id = Number(/corporations\/(\d+)/.exec(route.request().url())![1]);
    const corp = byId.get(id);
    if (!corp) return route.fallback();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        name: corp.name,
        ticker: corp.ticker,
        ceo_id: 1,
        creator_id: 1,
        member_count: 0,
        tax_rate: 0,
        faction_id: corp.factionId,
        home_station_id: corp.hqStationId,
        description: factionName.get(corp.factionId ?? 0) ? `An NPC corporation of the ${factionName.get(corp.factionId!)}.` : 'An NPC corporation.',
      }),
    });
  });
  await page.route('https://images.evetech.net/**', async (route) => {
    const match = /^\/(characters|corporations|alliances)\/(\d+)\//.exec(new URL(route.request().url()).pathname);
    if (!match) return route.continue();
    const id = Number(match[2]);
    const corp = byId.get(id);
    const fname = factionName.get(id);
    if (match[1] === 'corporations' && (corp || fname))
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: portraitSvg(corp?.name ?? fname!, 'corporations', id) });
    if (match[1] === 'characters' && id >= 3_000_000 && id < 4_000_000)
      return route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: portraitSvg('Agent ' + id, 'characters', id) });
    return route.fallback();
  });
}
