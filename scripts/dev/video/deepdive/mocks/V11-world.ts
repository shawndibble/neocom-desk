/**
 * V11: the Cold Harbor Circle on the deep-dive world. `openV11(page, pilot, path)` signs in as Arden (the full world) or
 * as another Member (a lean single-character world). The Firebase emulators run on 8191/9191: the app's fixed 8080/9099
 * are rewritten in the browser. Community callables are answered here with the real server modules, applied to Firestore.
 */
import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { installEsiMock } from '../../../../../e2e/support/mockEsi';
import { installSsoMock, EXP_SECONDS } from '../../../../../e2e/support/mockSso';
import { overviewLayoutSetting } from '../../../../../e2e/support/authSeed';
import { SCOPES } from '../../../../../e2e/support/fixtureData';
import { SCOPE_GROUPS } from '../../../../../src/esi/registry';
import { scopesForGroup } from '../../../../../src/esi/scopes';
import { installPersonalEsi } from '../../../sandbox/personalEsi';
import { openWorld } from '../world';
import { BASE_PRICE } from '../catalog';
import { ALLIANCE, STATIONS, SYSTEMS } from '../cast';
import { SKILLS } from '../skills';
import {
  ALL_PILOTS, CORPS, OWNER_HASH_BY_ID, P_ARDEN, P_JUNO, P_SELA, pilotById, type Pilot,
} from './V11-data';
import { adminDb } from './V11-seed';
import { portraitSvg } from '../portraits';

const require = createRequire(fileURLToPath(new URL('../../../../../functions/package.json', import.meta.url)));
void require;

const ACAO = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-pages' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const FIRESTORE_PORT = process.env.V11_FIRESTORE_PORT ?? '8191';
const AUTH_PORT = process.env.V11_AUTH_PORT ?? '9191';

export async function installEmulatorPorts(page: Page): Promise<void> {
  const proxy = (from: string, to: string) => async (route: Route) => {
    const request = route.request();
    const url = request.url().replace(`127.0.0.1:${from}`, `127.0.0.1:${to}`).replace(`localhost:${from}`, `127.0.0.1:${to}`);
    try {
      const response = await route.fetch({ url });
      await route.fulfill({ response, headers: { ...response.headers(), ...CORS } });
    } catch (error) {
      console.log('PROXY', String(error).slice(0, 120));
      await route.abort();
    }
  };
  const colonQuery = async (route: Route) => {
    const request = route.request();
    const raw = new URL(request.url());
    const pathname = decodeURIComponent(raw.pathname);
    const marker = '/documents/';
    const at = pathname.indexOf(marker);
    const parent = at < 0 ? '' : pathname.slice(at + marker.length, -':runQuery'.length);
    if (request.method() !== 'POST' || !pathname.endsWith(':runQuery') || !parent.includes(':')) return proxy('8080', FIRESTORE_PORT)(route);
    const body = request.postDataJSON() as { structuredQuery: { from: { collectionId: string; allDescendants?: boolean }[]; limit?: number } };
    const collectionId = body.structuredQuery.from[0]!.collectionId;
    const query = { ...body.structuredQuery, from: [{ collectionId, allDescendants: true }] };
    delete query.limit;
    const root = `projects/demo-neocom-desk/databases/(default)/documents/${parent}/${collectionId}/`;
    const response = await route.fetch({
      url: `http://127.0.0.1:${FIRESTORE_PORT}/v1/projects/demo-neocom-desk/databases/(default)/documents:runQuery`,
      headers: { ...request.headers(), authorization: 'Bearer owner' },
      postData: JSON.stringify({ structuredQuery: query }),
    });
    const rows = (await response.json()) as { document?: { name: string } }[];
    const kept = rows.filter((row) => !row.document || (row.document.name.startsWith(root) && !row.document.name.slice(root.length).includes('/')));
    const out = kept.length > 0 ? kept : [{ readTime: new Date().toISOString() }];
    await route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(out) });
  };
  await page.route(/^http:\/\/(127\.0\.0\.1|localhost):8080\//, colonQuery);
  await page.route(/^http:\/\/(127\.0\.0\.1|localhost):9099\//, proxy('9099', AUTH_PORT));
}

export async function installMint(page: Page): Promise<void> {
  await page.route('**/mintFirebaseToken', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const access = (route.request().postDataJSON() as { data?: { accessToken?: string } }).data?.accessToken ?? '';
    const payload = JSON.parse(Buffer.from(access.split('.')[1] ?? 'e30', 'base64url').toString('utf8')) as { sub?: string };
    const id = Number(/(\d+)$/.exec(payload.sub ?? '')?.[1] ?? P_ARDEN.id);
    const ownerHash = OWNER_HASH_BY_ID[id] ?? 'WORLD-ARDEN';
    const uid = `char:${id}`;
    const now = Math.floor(Date.now() / 1000);
    const token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
      iss: 'firebase-auth-emulator@example.com', sub: 'firebase-auth-emulator@example.com',
      aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
      iat: now, exp: now + 3600, uid, claims: { ownerHash },
    })}.`;
    await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ result: { token, uid, ownerHash } }) });
  });
}

type Caller = { uid: string; ownerHash: string };
function callerOf(header: string | undefined): Caller {
  const token = (header ?? '').replace(/^Bearer\s+/i, '');
  const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? 'e30', 'base64url').toString('utf8')) as Record<string, unknown>;
  return { uid: String(payload.user_id ?? payload.sub ?? payload.uid), ownerHash: String(payload.ownerHash ?? '') };
}

async function communityAnswer(action: string, data: Record<string, unknown>, caller: Caller): Promise<unknown | undefined> {
  const db = adminDb();
  const store = await import('../../../../../functions/src/communityRequestsStore');
  const reqs = await import('../../../../../functions/src/communityRequests');
  const payouts = await import('../../../../../functions/src/communityFleetPayoutsStore');
  const payoutRules = await import('../../../../../functions/src/communityFleetPayouts');
  switch (action) {
    case 'postCommunityRequestCallable':
      return store.postRequest(db, caller, reqs.parsePostRequestInput(data));
    case 'createCommunityFleetPayoutCallable':
      return payouts.createFleetPayout(db, caller, payoutRules.parseCreateFleetPayoutInput(data));
    case 'setCommunityFleetShareDoneCallable': {
      const input = payoutRules.parseSetFleetShareDoneInput(data);
      await payouts.setFleetShareDone(db, caller, input.communityId, input.payoutId, input.shareId, input.paid);
      return null;
    }
    default:
      return undefined;
  }
}

export async function installCommunityCall(page: Page): Promise<void> {
  await page.route('**/communityCall', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = (request.postDataJSON() as { data?: { action?: string; data?: Record<string, unknown> } } | null)?.data;
    if (!body?.action) return route.fallback();
    try {
      const answer = await communityAnswer(body.action, body.data ?? {}, callerOf(request.headers()['authorization']));
      if (answer === undefined) {
        console.log('UNANSWERED CALLABLE', body.action);
        return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: { status: 'UNIMPLEMENTED', message: body.action } }) });
      }
      await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ result: answer }) });
    } catch (error) {
      console.log('CALLABLE ERROR', body.action, String(error));
      await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: { status: 'INTERNAL', message: String(error) } }) });
    }
  });
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: { ...ACAO, 'x-pages': '1' }, body: JSON.stringify(body) });

BASE_PRICE[33519] = 31_232_000;
BASE_PRICE[33475] = 8_400_000;

export const esiLog: { method: string; path: string; body: unknown }[] = [];

export const buybackContract = { mode: 'none' as 'none' | 'outstanding' | 'finished', price: 0, issuedAt: 0 };
export const BUYBACK_CONTRACT_ID = 162_004_417;

export async function installBuybackContract(page: Page): Promise<void> {
  const { SALVAGE_LINES, typeId, P_ARDEN: arden, P_BRANN: brann } = await import('./V11-data');
  const json = (route: Route, body: unknown) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
      body: JSON.stringify(body),
    });
  await page.route(new RegExp(`/characters/${arden.id}/contracts(/|\\?|$)`), (route) => {
    if (buybackContract.mode === 'none') return route.fallback();
    const path = new URL(route.request().url()).pathname;
    if (/\/contracts\/\d+\/items\/?$/.test(path)) {
      return json(
        route,
        SALVAGE_LINES.map(([name, quantity], index) => ({
          record_id: 7_000_000 + index, type_id: typeId(name), quantity, is_included: true, is_singleton: false,
        }))
      );
    }
    if (!/\/contracts\/?$/.test(path)) return route.fallback();
    const finished = buybackContract.mode === 'finished';
    const issued = buybackContract.issuedAt || Date.now() - 1_800_000;
    return json(route, [
      {
        contract_id: BUYBACK_CONTRACT_ID, issuer_id: arden.id, issuer_corporation_id: arden.corpId, assignee_id: brann.id,
        acceptor_id: finished ? brann.id : 0, availability: 'personal', for_corporation: false, type: 'item_exchange',
        status: finished ? 'finished' : 'outstanding', title: 'Salvage to Brann Oakes', price: buybackContract.price, reward: 0, volume: 1240.5,
        date_issued: new Date(issued).toISOString(), date_expired: new Date(issued + 14 * 86_400_000).toISOString(),
        ...(finished ? { date_accepted: new Date(issued + 3_600_000).toISOString(), date_completed: new Date(issued + 3_600_000).toISOString() } : {}),
        start_location_id: 60_003_109, end_location_id: 60_003_109,
      },
    ]);
  });
}

export async function dropContractsCache(page: Page): Promise<void> {
  await page.evaluate(async (characterId) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stores = ['esiCache', 'esiCacheMeta'].filter((name) => database.objectStoreNames.contains(name));
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(stores, 'readwrite');
      for (const name of stores) tx.objectStore(name).delete([characterId, 'contracts']);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, P_ARDEN.id);
}

export async function installR2(page: Page): Promise<void> {
  await page.route('https://data.neocomdesk.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ lastSyncedAt: Date.now() - 600_000, types: {}, regionIds: [10000002] }),
    })
  );
}

export async function installV11Images(page: Page, includeArden = false): Promise<void> {
  await page.route('https://images.evetech.net/characters/**', async (route) => {
    const id = Number(/^\/characters\/(\d+)\//.exec(new URL(route.request().url()).pathname)?.[1]);
    const p = pilotById(id);
    if (!p || (p.id === P_ARDEN.id && !includeArden)) return route.fallback();
    await route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: ACAO, body: portraitSvg(p.name, 'characters', id) });
  });
}

export async function installV11Esi(page: Page): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...CORS, 'access-control-expose-headers': 'x-pages' } });
    if (method === 'POST' && path === '/universe/ids') {
      const names = (request.postDataJSON() as string[]).map((n) => n.toLowerCase());
      const characters = ALL_PILOTS.filter((p) => names.includes(p.name.toLowerCase())).map((p) => ({ id: p.id, name: p.name }));
      return json(route, characters.length > 0 ? { characters } : {});
    }
    if (method === 'POST' && path === '/universe/names') {
      const ids = request.postDataJSON() as number[];
      const known = (id: number) => {
        const p = pilotById(id);
        if (p) return { id, name: p.name, category: 'character' };
        const c = CORPS.find((corp) => corp.id === id);
        return c ? { id, name: c.name, category: 'corporation' } : undefined;
      };
      if (ids.every((id) => known(id))) return json(route, ids.map((id) => known(id)));
      return route.fallback();
    }
    if (method === 'POST' && path === '/characters/affiliation') {
      const ids = request.postDataJSON() as number[];
      if (ids.every((id) => pilotById(id))) {
        return json(route, ids.map((id) => ({ character_id: id, corporation_id: pilotById(id)!.corpId, ...(pilotById(id)!.corpId === 98_000_001 ? { alliance_id: ALLIANCE.id } : {}) })));
      }
      return route.fallback();
    }
    const info = /^\/characters\/(\d+)$/.exec(path);
    if (info && method === 'GET' && pilotById(Number(info[1])) && Number(info[1]) !== P_ARDEN.id) {
      const p = pilotById(Number(info[1]))!;
      return json(route, {
        name: p.name, corporation_id: p.corpId, birthday: '2021-05-02T10:11:00Z', bloodline_id: 1, gender: 'male', race_id: 1, security_status: 1.2,
      });
    }
    const corp = /^\/corporations\/(\d+)$/.exec(path);
    if (corp) {
      const c = CORPS.find((entry) => entry.id === Number(corp[1]));
      if (c && c.id !== 98_000_001) return json(route, { name: c.name, ticker: c.ticker, ceo_id: 91_000_100, creator_id: 91_000_100, member_count: 14, tax_rate: 0.1, home_station_id: STATIONS.nourvukaiken, date_founded: '2022-03-11T18:00:00Z' });
    }
    if (method === 'POST' && /^\/characters\/\d+\/fittings\/?$/.test(path)) {
      esiLog.push({ method, path, body: request.postDataJSON() });
      return json(route, { fitting_id: 770_011_204 }, 201);
    }
    if (method === 'POST' && path.startsWith('/ui/')) {
      esiLog.push({ method, path, body: null });
      return route.fulfill({ status: 204, headers: CORS });
    }
    return route.fallback();
  });
}

const scopes = [...new Set([...SCOPES, ...SCOPE_GROUPS.flatMap((group) => scopesForGroup(group))])];

function accessTokenFor(p: Pilot): string {
  return `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ sub: `CHARACTER:EVE:${p.id}`, name: p.name, owner: p.ownerHash, exp: EXP_SECONDS, scp: scopes, iss: 'login.eveonline.com' })}.fakesig`;
}

const SP_AT = [0, 250, 1415, 8000, 45255, 256000];
function juno() {
  const low: Record<string, number> = { 'Spaceship Command': 3, 'Gallente Frigate': 3, 'Caldari Frigate': 3, 'Gallente Cruiser': 1, 'Drones': 3, 'Mining Frigate': 3, Salvaging: 4, 'Salvaging Drone Operation': 0 };
  return low;
}
function leanSkills(p: Pilot) {
  const levels = p.id === P_JUNO.id ? juno() : {};
  const skills = SKILLS.map((skill) => {
    const level = p.id === P_JUNO.id ? (levels[skill.name] ?? (skill.rank <= 2 ? 2 : 0)) : p.id === P_SELA.id ? 4 : 3;
    return { skill_id: skill.typeID, trained_skill_level: level, active_skill_level: level, skillpoints_in_skill: Math.round(SP_AT[level]! * skill.rank) };
  }).filter((entry) => entry.trained_skill_level > 0);
  return { skills, total_sp: skills.reduce((sum, s) => sum + s.skillpoints_in_skill, 0), unallocated_sp: 0 };
}

async function installLean(page: Page, p: Pilot): Promise<void> {
  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const m = /^\/characters\/(\d+)\/(.*)$/.exec(path);
    if (!m || Number(m[1]) !== p.id || request.method() !== 'GET') return route.fallback();
    const rest = m[2]!.replace(/\/$/, '');
    switch (rest) {
      case 'skills': return json(route, leanSkills(p));
      case 'skillqueue': return json(route, []);
      case 'attributes': return json(route, { intelligence: 20, memory: 20, perception: 20, willpower: 20, charisma: 19, bonus_remaps: 1 });
      case 'implants': return json(route, []);
      case 'location': return json(route, { solar_system_id: SYSTEMS.nourvukaiken, station_id: STATIONS.nourvukaiken });
      case 'online': return json(route, { online: true, last_login: new Date().toISOString(), last_logout: new Date(Date.now() - 36e5).toISOString(), logins: 40 });
      case 'ship': return json(route, { ship_item_id: 1, ship_name: 'Scrap Noctis', ship_type_id: 17636 });
      case 'wallet': return json(route, 48_220_315.5);
      case 'fittings': return json(route, []);
      default: return route.fallback();
    }
  });
}

async function seedLean(page: Page, p: Pilot, path: string, settings: readonly { key: string; value: unknown }[]) {
  await page.route('**/__v11-seed-blank', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>seed</title>' }));
  await page.goto('./__v11-seed-blank');
  await page.evaluate(async (seed) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom', 10);
      request.onupgradeneeded = () => {
        for (const [name, keyPath] of Object.entries({ characters: 'characterId', tokens: 'characterId', settings: 'key' })) request.result.createObjectStore(name, { keyPath });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['characters', 'tokens', 'settings'], 'readwrite');
      tx.objectStore('characters').put({ characterId: seed.id, name: seed.name, ownerHash: seed.hash, addedAt: Date.now() - 30 * 86_400_000 });
      tx.objectStore('tokens').put({ characterId: seed.id, accessToken: seed.token, refreshToken: `fake-refresh-${seed.id}`, expiresAt: seed.exp * 1000, scopes: seed.scopes });
      for (const s of seed.settings) tx.objectStore('settings').put(s);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, {
    id: p.id, name: p.name, hash: p.ownerHash, token: accessTokenFor(p), exp: EXP_SECONDS, scopes,
    settings: [
      { key: 'activeCharacterId', value: p.id },
      { key: 'sync.navHidden', value: [] },
      { key: 'hintCounts', value: { rowHint: 1, goTo: 1, columnPickerHint: 1 } },
      ...settings,
    ],
  });
  await page.goto(path);
}

export interface OpenOptions {
  settings?: readonly { key: string; value: unknown }[];
  before?: (page: Page) => Promise<void>;
}

export async function openV11(page: Page, pilot: Pilot, path: string, options: OpenOptions = {}): Promise<void> {
  await installEmulatorPorts(page);
  const common = async (p: Page) => {
    await installMint(p);
    await installCommunityCall(p);
    await installV11Esi(p);
    await installV11Images(p, pilot.id !== P_ARDEN.id);
    await installR2(p);
    await installBuybackContract(p);
    await options.before?.(p);
  };
  const watch = [
    { key: 'notifications.permissionPrompt', value: { seen: true, outcome: null } },
    { key: 'notifications.alertsOfferSeen', value: true },
    { key: `communityWatch:${pilot.id}`, value: true },
    ...(pilot.id === P_ARDEN.id ? [{ key: `communityAdmin:${pilot.id}`, value: true }] : []),
  ];
  const settings = [...watch, ...(options.settings ?? [])];
  if (pilot.id === P_ARDEN.id) {
    await openWorld(page, path, { warm: false, settings, before: common });
    return;
  }
  await installSsoMock(page, scopes);
  await installEsiMock(page);
  await installPersonalEsi(page);
  await common(page);
  await installLean(page, pilot);
  void overviewLayoutSetting;
  void readFileSync;
  await seedLean(page, pilot, path, [overviewLayoutSetting([{ kind: 'training', size: 'M' }]), ...settings]);
}

export async function seedArdenPlan(page: Page, path: string): Promise<void> {
  const { PLAN_ENTRIES, PLAN_ID, PLAN_NAME, skillId } = await import('./V11-data');
  const plan = {
    id: PLAN_ID, characterId: P_ARDEN.id, name: PLAN_NAME, remapCount: 0, updatedAt: Date.now() - 2 * 86_400_000,
    entries: PLAN_ENTRIES.map(([name, targetLevel]) => ({ skillTypeID: skillId(name), targetLevel })),
  };
  await page.evaluate(async (record) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction('skillPlans', 'readwrite');
      tx.objectStore('skillPlans').put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, plan);
  await page.goto(path);
}
