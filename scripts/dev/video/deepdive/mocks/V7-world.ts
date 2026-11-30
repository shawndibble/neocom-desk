/**
 * V7: the moon-mining evening on top of the deep-dive world. A virtual clock (Saturday EVE time, set per
 * spec with page.clock), Orebound's shared pop answered in the browser, Arden's mining ledger, the
 * Copperline payee, the buyback contract, a fake Janice, the wallet journal's two donations and the
 * ESI window/waypoint POSTs (204, recorded). Install through openWorld's `before`.
 */
import type { Page, Route } from '@playwright/test';
import { contractItems, contracts, nameFor } from '../../../sandbox/socialEsi';
import { walletBooks } from '../wallet';
import { ARDEN, ALLIANCE, CORPORATION, STATIONS } from '../cast';
import { aggregate, bookAt, regionBook } from '../market';
import { installMint } from './D13-callables';
import { nameOf } from './D13-esi';
import {
  ARDEN_ID, BUYER, FLEETMATES, COPPERLINE_MOON, COPPERLINE_REFINERY, CPLM, DAY, HEK, MINED_TODAY, MINED_YESTERDAY, MOON, MM_DD_TODAY,
  MM_DD_YESTERDAY, OREBC, ORE, POP_AT, POP_EXPIRES, POP_ORE, POP_READY, REFINERY, SAREKUWA, TODAY, YESTERDAY, at, idNames, registerOrePrices,
} from './V7-data';

export interface V7State {
  virtualStart: number;
  realStart: number;
  popSurveyId?: string;
  paid: { orebound: boolean; copperline: boolean };
  calls: { kind: string; url: string; at: number }[];
  oreboundCode: string;
  copperlineSystem: string;
  scanStamp?: number;
  oreboundAmount?: number;
  oreboundReason?: string;
  copperlineAmount?: number;
  copperlineReason?: string;
}

export const makeState = (virtualStart: number): V7State => ({
  virtualStart,
  realStart: Date.now(),
  paid: { orebound: false, copperline: false },
  calls: [],
  oreboundCode: '',
  copperlineSystem: 'Hek',
});
export const virtualNow = (s: V7State) => s.virtualStart + (Date.now() - s.realStart);

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'x-pages' };
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: { ...CORS, 'x-pages': '1' }, body: JSON.stringify(body) });
const iso = (ms: number) => new Date(ms).toISOString();

export const JANICE_URL = 'https://janice.e-351.com/a/Ke7Wp2';
export const HOLD_TEXT = MINED_TODAY.map((o) => `${o.name}\t${o.quantity}`).join('\n');

export function popView(s: V7State) {
  return {
    id: 'pop-orebc-1',
    extractionId: 'x-orebc-1',
    moonId: MOON.id,
    structureId: REFINERY.id,
    refineryName: REFINERY.name,
    solarSystemId: SAREKUWA,
    popTime: 'auto-fracture',
    popAt: iso(POP_AT),
    readyAt: iso(POP_READY),
    autoFractureAt: iso(POP_AT),
    fractured: false,
    startedAt: iso(POP_READY - 5 * DAY),
    expiresAt: iso(POP_EXPIRES),
    ore: POP_ORE,
    oreShared: true,
    notes: 'Fleet forms at the refinery. Compress before you leave the belt.',
    ...(s.popSurveyId ? { surveyId: s.popSurveyId } : {}),
    ratePct: 10,
    corporationId: OREBC.id,
    syncedAt: s.virtualStart - 20 * 60_000,
    viewerCharacterIds: [ARDEN_ID],
  };
}

function armUi(page: Page, s: V7State) {
  return page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (method === 'POST' && path.startsWith('/ui/')) {
      s.calls.push({ kind: path, url: url.search, at: virtualNow(s) });
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (path === '/universe/names' && method === 'POST') {
      const ids = request.postDataJSON() as number[];
      return json(route, ids.map((id) => {
        const found = idNames.get(id) ?? nameOf(id) ?? nameFor(id);
        return { id, ...(found ?? { name: `Unknown ${id}`, category: 'character' }) };
      }));
    }
    if (path === '/universe/ids' && method === 'POST') {
      const names = request.postDataJSON() as string[];
      const known = [OREBC, CPLM, ...FLEETMATES, BUYER];
      const hit = (kind: 'corporations' | 'characters') =>
        names.flatMap((n) => known.filter((k) => k.name.toLowerCase() === n.toLowerCase() && (kind === 'corporations') === ('ticker' in k)).map((k) => ({ id: k.id, name: k.name })));
      const corporations = hit('corporations');
      const characters = hit('characters');
      return json(route, { ...(corporations.length ? { corporations } : {}), ...(characters.length ? { characters } : {}) });
    }
    const corp = /^\/corporations\/(\d+)$/.exec(path);
    if (corp && (Number(corp[1]) === OREBC.id || Number(corp[1]) === CPLM.id)) {
      const c = Number(corp[1]) === OREBC.id ? OREBC : CPLM;
      return json(route, {
        name: c.name, ticker: c.ticker, ceo_id: 95_400_099, creator_id: 95_400_099, member_count: c === OREBC ? 41 : 17, tax_rate: 0.1,
        ...(c === OREBC ? { alliance_id: ALLIANCE.id } : {}), home_station_id: STATIONS.nourvukaiken, date_founded: '2022-03-11T18:00:00Z',
      });
    }
    const moon = /^\/universe\/moons\/(\d+)$/.exec(path);
    if (moon) {
      const m = [MOON, COPPERLINE_MOON].find((x) => x.id === Number(moon[1]));
      if (m) return json(route, { moon_id: m.id, name: m.name, system_id: m.systemId, position: { x: 1, y: 2, z: 3 } });
    }
    const structure = /^\/universe\/structures\/(\d+)$/.exec(path);
    if (structure) {
      const st = [REFINERY, COPPERLINE_REFINERY].find((x) => x.id === Number(structure[1]));
      if (st) {
        return json(route, {
          name: 'fullName' in st ? st.fullName : st.name, owner_id: st === REFINERY ? OREBC.id : CPLM.id,
          solar_system_id: st === REFINERY ? SAREKUWA : HEK, type_id: 35835,
        });
      }
    }
    if (/^\/corporations\/98000001\/structures\/skyhooks\/?$/.test(path)) return json(route, { skyhooks: [] });
    if (/^\/corporations?\/98000001\/(mining\/extractions|starbases)\/?$/.test(path)) return json(route, []);
    if (path === `/characters/${ARDEN_ID}/mining/` || path === `/characters/${ARDEN_ID}/mining`) return json(route, miningLedger());
    if (path === `/characters/${ARDEN_ID}/wallet/journal` || path === `/characters/${ARDEN_ID}/wallet/journal/`) return json(route, journal(s));
    if (path === `/characters/${ARDEN_ID}/contracts` || path === `/characters/${ARDEN_ID}/contracts/`) {
      return json(route, [buybackContract(), ...contracts()]);
    }
    const items = /^\/characters\/\d+\/contracts\/(\d+)\/items\/?$/.exec(path);
    if (items) {
      if (Number(items[1]) === BUYBACK_ID) return json(route, holdItems());
      return json(route, contractItems(Number(items[1])));
    }
    return route.fallback();
  });
}

const BUYBACK_ID = 310_001;

function miningLedger() {
  const rows: unknown[] = [];
  const day = (back: number) => new Date(Date.UTC(2026, 10, 28 - back)).toISOString().slice(0, 10);
  const belts = [1230, 1228, 1224, 18];
  const systems = [30001376, 30001379, SAREKUWA];
  for (let back = 25; back >= 2; back -= 1) {
    if (back % 6 === 3) continue;
    belts.forEach((typeId, index) => {
      if ((back + index) % 3 === 2) return;
      rows.push({ date: day(back), quantity: 22_000 + ((back * 7 + index * 13) % 9) * 1_700, solar_system_id: systems[(back + index) % 3], type_id: typeId });
    });
  }
  for (const o of MINED_YESTERDAY) rows.push({ date: YESTERDAY, quantity: o.quantity, solar_system_id: HEK, type_id: o.typeId });
  for (const o of MINED_TODAY) rows.push({ date: TODAY, quantity: o.quantity, solar_system_id: SAREKUWA, type_id: o.typeId });
  return rows;
}

function jitaBuy(typeId: number): number {
  return Number(aggregate(bookAt(STATIONS.jita, typeId)).buy.max);
}
export function holdValueAt90(): number {
  return Math.round(MINED_TODAY.reduce((sum, o) => sum + o.quantity * jitaBuy(o.typeId), 0) * 0.9);
}

function buybackContract() {
  const issued = at(23, 40);
  return {
    contract_id: BUYBACK_ID, issuer_id: ARDEN_ID, issuer_corporation_id: CORPORATION.id, assignee_id: BUYER.id, acceptor_id: 0,
    type: 'item_exchange', status: 'outstanding', for_corporation: false, availability: 'personal', date_issued: iso(issued),
    date_expired: iso(issued + 14 * DAY), title: JANICE_URL, price: holdValueAt90(), reward: 0, volume: MINED_TODAY.reduce((a, o) => a + o.quantity * 10, 0),
    start_location_id: STATIONS.nourvukaiken,
  };
}
function holdItems() {
  return MINED_TODAY.map((o, i) => ({ record_id: 3_100_010 + i, type_id: o.typeId, quantity: o.quantity, is_included: true, is_singleton: false }));
}

function journal(s: V7State) {
  const cutoff = virtualNow(s);
  const base = walletBooks(ARDEN_ID).journal.filter((r) => Date.parse(r.date) <= cutoff);
  const rows: Record<string, unknown>[] = [...base];
  let balance = (base[0]?.balance as number | undefined) ?? 3_800_000_000;
  const donation = (id: number, when: number, amount: number, to: number, reason: string, toName: string) => {
    balance -= amount;
    return {
      id, date: iso(when), ref_type: 'player_donation', amount: -amount, balance, first_party_id: ARDEN_ID, second_party_id: to,
      description: `${ARDEN.name} deposited cash into ${toName}'s account`, reason,
    };
  };
  const added: Record<string, unknown>[] = [];
  if (s.paid.orebound) added.push(donation(7_000_000_001, at(7, 5, 29), s.oreboundAmount ?? 0, OREBC.id, s.oreboundReason ?? '', OREBC.name));
  if (s.paid.copperline) added.push(donation(7_000_000_002, at(7, 7, 29), s.copperlineAmount ?? 0, CPLM.id, s.copperlineReason ?? '', CPLM.name));
  return [...added.reverse(), ...rows];
}

function armCallables(page: Page, s: V7State) {
  return page.route('**/corpTaxBookCall', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fallback();
    const body = (request.postDataJSON() as { data?: { action?: string; data?: Record<string, unknown> } } | null)?.data;
    const reply = (result: unknown) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ result }) });
    if (body?.action === 'listSharedPopsCallable') return reply({ pops: [popView(s)] });
    if (body?.action === 'linkSharedPopSurveyCallable') {
      const data = body.data as { surveyId: string };
      s.popSurveyId = data.surveyId;
      return reply({ linked: true });
    }
    return route.fallback();
  });
}

function armFirestoreClock(page: Page, s: V7State) {
  return page.route(/:8080\/v1\/projects\/.*documents:commit/, async (route) => {
    const request = route.request();
    if (request.method() !== 'POST') return route.fallback();
    const body = request.postDataJSON() as { writes?: { update?: { fields?: Record<string, unknown> }; updateTransforms?: { fieldPath: string; setToServerValue?: string }[] }[] } | null;
    let changed = false;
    for (const write of body?.writes ?? []) {
      const keep: { fieldPath: string; setToServerValue?: string }[] = [];
      for (const transform of write.updateTransforms ?? []) {
        if (transform.setToServerValue === 'REQUEST_TIME' && write.update?.fields) {
          const scan = /\/surveyScans\//.test((write.update as { name?: string }).name ?? '');
          const stamp = scan && s.scanStamp !== undefined ? s.scanStamp : virtualNow(s);
          if (scan) s.scanStamp = undefined;
          write.update.fields[transform.fieldPath] = { timestampValue: iso(stamp) };
          changed = true;
        } else keep.push(transform);
      }
      if (changed) write.updateTransforms = keep;
    }
    if (!changed) return route.fallback();
    await route.continue({ postData: JSON.stringify(body) });
  });
}

function armJanice(page: Page) {
  return Promise.all([
    page.route('https://janice.neocomdesk.com/**', async (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ url: JANICE_URL }) });
    }),
    page.context().route('https://janice.e-351.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: janicePage() })),
  ]);
}

function janicePage(): string {
  const rows = MINED_TODAY.map((o) => {
    const buy = jitaBuy(o.typeId);
    return `<tr><td>${o.name}</td><td>${o.quantity.toLocaleString('en-US')}</td><td>${buy.toFixed(2)}</td><td>${(o.quantity * buy * 0.9).toLocaleString('en-US', { maximumFractionDigits: 0 })}</td></tr>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Janice</title><style>
body{background:#14181f;color:#dfe4ec;font:15px system-ui;margin:0;padding:40px}h1{font-size:22px;margin:0 0 4px}.sub{color:#8d97a6;margin-bottom:22px}
table{border-collapse:collapse;min-width:640px}th,td{padding:8px 14px;text-align:right;border-bottom:1px solid #2a313c}th:first-child,td:first-child{text-align:left}th{color:#8d97a6;font-weight:600}
.total{margin-top:18px;font-size:18px}</style></head><body><h1>Appraisal Ke7Wp2</h1><div class="sub">Jita 4-4 buy · 90% of market</div>
<table><tr><th>Item</th><th>Quantity</th><th>Jita buy</th><th>At 90%</th></tr>${rows}</table>
<div class="total">Total at 90%: ${holdValueAt90().toLocaleString('en-US')} ISK</div></body></html>`;
}

export async function seedPayee(page: Page): Promise<void> {
  await page.evaluate(async (payee) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['payees'], 'readwrite');
      tx.objectStore('payees').put(payee);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, { id: 'payee-copperline', characterId: ARDEN_ID, name: CPLM.name, defaultTaxPct: 8, entityId: CPLM.id, entityKind: 'corporation', updatedAt: Date.now() });
}

export async function installDepth(page: Page) {
  await page.route('https://market.fuzzwork.co.uk/**', async (route) => {
    const url = new URL(route.request().url());
    const station = Number(url.searchParams.get('station'));
    const region = Number(url.searchParams.get('region'));
    if (!station && !region) return route.fallback();
    const types = (url.searchParams.get('types') ?? '').split(',').map(Number).filter(Boolean);
    const out: Record<string, unknown> = {};
    for (const typeId of types) {
      const book = station ? bookAt(station, typeId) : regionBook(region, typeId);
      out[String(typeId)] = aggregate(book.map((o) => ({ ...o, volume_remain: o.volume_remain * 4000 })));
    }
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(out) });
  });
  await page.route(/https:\/\/esi\.evetech\.net(\/[^?]*)?\/markets\/\d+\/orders\/?(\?.*)?$/, async (route) => {
    const url = new URL(route.request().url());
    const region = Number(/markets\/(\d+)\/orders/.exec(url.pathname)?.[1]);
    const typeId = Number(url.searchParams.get('type_id'));
    if (!typeId) return route.fallback();
    const side = url.searchParams.get('order_type') ?? 'all';
    const body = regionBook(region, typeId)
      .filter((o) => side === 'all' || (side === 'buy') === o.is_buy_order)
      .map((o) => ({ ...o, volume_remain: o.volume_remain * 4000, volume_total: o.volume_total * 4000 }));
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages', 'x-pages': '1' }, body: JSON.stringify(body) });
  });
}

export async function installV7(page: Page, s: V7State): Promise<void> {
  registerOrePrices();
  await installMint(page);
  await armCallables(page, s);
  await armUi(page, s);
  await armFirestoreClock(page, s);
  await armJanice(page);
}

export { MM_DD_TODAY, MM_DD_YESTERDAY, ORE };
