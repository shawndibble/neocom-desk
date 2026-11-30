import type { Page, Route } from '@playwright/test';
import { ALLIANCE, ARDEN, CORPORATION } from '../cast';

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

interface Alliance { id: number; name: string; ticker: string }
interface Corp { id: number; name: string; ticker: string; allianceId: number | null }
interface Pilot {
  id: number;
  name: string;
  corpId: number;
  ageMonths: number;
  security: number;
  kills30d?: number;
  stats?: { kills: number; losses: number; solo: number; danger: number; gang: number };
  hulls?: number[];
}

const ALLIANCES: Alliance[] = [
  { id: 99_011_204, name: 'Ashen Meridian Pact', ticker: 'AMP' },
  { id: 99_007_861, name: 'Redline Vanguard Coalition', ticker: 'RVC' },
  { id: 99_013_330, name: 'Pale Harbor Accord', ticker: 'PHA' },
];
const CORPS: Corp[] = [
  { id: 98_702_201, name: 'Deepcut Mining Cooperative', ticker: 'DEEPC', allianceId: null },
  { id: 98_702_377, name: 'Black Ledger Reavers', ticker: 'BLRV', allianceId: 99_011_204 },
  { id: 98_719_288, name: 'Lowmarch Freight Union', ticker: 'LMFU', allianceId: null },
  { id: 98_695_731, name: 'Cinder Gate Collective', ticker: 'CGC', allianceId: null },
  { id: 98_688_052, name: 'Kestrel Reach Expeditionary', ticker: 'KRX', allianceId: 99_007_861 },
  { id: 98_711_603, name: 'Obsidian Tithe', ticker: 'OBTI', allianceId: 99_013_330 },
];
const corp = (prefix: string) => CORPS.find((x) => x.name.startsWith(prefix))!.id;

// Hull ids: Sabre 22456, Loki 29990, Hurricane 24702, Muninn 12015, Ferox 16227, Stiletto 11196, Cerberus 11993, Caracal 621
export const PILOTS: Pilot[] = [
  { id: 2_121_000_101, name: 'Quill Harrow', corpId: corp('Deepcut'), ageMonths: 31, security: 1.4 },
  { id: 2_121_000_102, name: 'Corin Vale', corpId: corp('Deepcut'), ageMonths: 22, security: 0.6 },
  { id: 2_121_000_103, name: 'Tamsin Hollow', corpId: corp('Deepcut'), ageMonths: 14, security: 2.1 },
  { id: 2_121_000_104, name: 'Rook Adaire', corpId: corp('Black Ledger'), ageMonths: 58, security: -4.6,
    kills30d: 17, stats: { kills: 611, losses: 120, solo: 54, danger: 81, gang: 72 }, hulls: [22456, 29990] },
  { id: 2_121_000_105, name: 'Kesh Varn', corpId: corp('Black Ledger'), ageMonths: 36, security: -2.8,
    kills30d: 8, stats: { kills: 203, losses: 66, solo: 12, danger: 69, gang: 84 }, hulls: [24702, 12015] },
  { id: 2_121_000_106, name: 'Ilsa Morrow', corpId: corp('Black Ledger'), ageMonths: 19, security: -1.1,
    kills30d: 3, stats: { kills: 41, losses: 28, solo: 2, danger: 52, gang: 90 }, hulls: [11196] },
  { id: 2_121_000_107, name: 'Dace Kirrin', corpId: corp('Lowmarch'), ageMonths: 44, security: 3.1 },
  { id: ARDEN.id, name: ARDEN.name, corpId: CORPORATION.id, ageMonths: 92, security: 3.2 },
  { id: 2_121_000_109, name: 'Neve Ostrander', corpId: corp('Deepcut'), ageMonths: 9, security: 0 },
  { id: 2_121_000_110, name: 'Halden Pryce', corpId: corp('Obsidian'), ageMonths: 63, security: -1.9,
    kills30d: 5, stats: { kills: 143, losses: 60, solo: 9, danger: 58, gang: 90 }, hulls: [16227] },
  { id: 2_121_000_111, name: 'Soren Takeda', corpId: corp('Lowmarch'), ageMonths: 27, security: 0.8 },
  { id: 2_121_000_112, name: 'Vey Lancaster', corpId: corp('Cinder'), ageMonths: 48, security: 1.7 },
  { id: 2_121_000_113, name: 'Brin Castellan', corpId: corp('Kestrel'), ageMonths: 34, security: -0.7,
    kills30d: 12, stats: { kills: 318, losses: 74, solo: 21, danger: 71, gang: 78 }, hulls: [24702, 11993] },
  { id: 2_121_000_114, name: 'Orla Venn', corpId: CORPORATION.id, ageMonths: 40, security: 2.6 },
  { id: 2_121_000_115, name: 'Garrick Dunmore', corpId: corp('Black Ledger'), ageMonths: 52, security: -4.9,
    kills30d: 24, stats: { kills: 902, losses: 140, solo: 88, danger: 84, gang: 66 }, hulls: [22456, 11196] },
  { id: 2_121_000_116, name: 'Seren Vask', corpId: corp('Cinder'), ageMonths: 6, security: 0 },
];
export const LOCAL_1 = PILOTS.slice(0, 14).map((p) => p.name);
export const LOCAL_2 = PILOTS.map((p) => p.name);

const allCorps: Corp[] = [
  ...CORPS,
  { id: CORPORATION.id, name: CORPORATION.name, ticker: CORPORATION.ticker, allianceId: ALLIANCE.id },
];
const allAlliances: Alliance[] = [...ALLIANCES, { id: ALLIANCE.id, name: ALLIANCE.name, ticker: ALLIANCE.ticker }];
const pilotById = new Map(PILOTS.map((p) => [p.id, p]));
const pilotByName = new Map(PILOTS.map((p) => [p.name.toLowerCase(), p]));
const corpById = new Map(allCorps.map((x) => [x.id, x]));
const allianceById = new Map(allAlliances.map((x) => [x.id, x]));

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

function killList(pilot: Pilot, side: 'kills' | 'losses'): unknown[] {
  if (side === 'losses') {
    if (!pilot.stats) return [];
    return Array.from({ length: 5 }, (_, i) => ({
      killmail_id: 130_000_000 + (pilot.id % 1000) * 100 + (50 - i),
      killmail_time: iso(Date.now() - (9 + i * 41) * DAY),
      solar_system_id: 30_002_813,
      victim: { character_id: pilot.id, corporation_id: pilot.corpId, ship_type_id: pilot.hulls?.[i % pilot.hulls.length] ?? 22456, items: [] },
      attackers: [{ character_id: 2_100_000_000 + i, final_blow: true, ship_type_id: 24_698 }],
      zkb: { hash: `c3${pilot.id}${i}`.padEnd(40, 'a').slice(0, 40), totalValue: 90_000_000 + i * 6_000_000, labels: ['loc:nullsec', 'pvp'] },
    }));
  }
  const count = pilot.kills30d ?? 0;
  if (count === 0) return [];
  const victimHulls = [626, 621, 24_698, 16_242, 593, 585, 16_240];
  return Array.from({ length: Math.min(200, count + 12) }, (_, i) => ({
    killmail_id: 131_000_000 + (pilot.id % 1000) * 500 + (400 - i),
    killmail_time: iso(Date.now() - (i < count ? (i + 0.4) * (28 / count) : 31 + (i - count) * 9) * DAY),
    solar_system_id: i % 3 === 0 ? 30_002_813 : 30_002_809,
    victim: { character_id: 2_105_000_000 + i, ship_type_id: victimHulls[i % victimHulls.length], items: [] },
    attackers: [
      { character_id: pilot.id, corporation_id: pilot.corpId, ship_type_id: (pilot.hulls ?? [22456])[i % (pilot.hulls?.length ?? 1)], final_blow: i % 2 === 0 },
      ...(i % 4 === 0 ? [] : [{ character_id: 2_106_000_000 + i, ship_type_id: 11_993 }]),
    ],
    zkb: { hash: `c3k${pilot.id}${i}`.padEnd(40, 'b').slice(0, 40), totalValue: 18_000_000 + (i % 7) * 9_000_000, labels: [i % 5 === 0 ? 'loc:lowsec' : 'loc:nullsec', 'pvp'] },
  }));
}

function zkillStats(pilot: Pilot): unknown {
  if (!pilot.stats) return { error: 'Invalid type or id' };
  const s = pilot.stats;
  return {
    shipsDestroyed: s.kills, shipsLost: s.losses, soloKills: s.solo,
    iskDestroyed: s.kills * 61_000_000, iskLost: s.losses * 47_000_000,
    dangerRatio: s.danger, gangRatio: s.gang,
    topAllTime: [{ type: 'ship', data: (pilot.hulls ?? [22456]).map((id, i) => ({ shipTypeID: id, kills: Math.round(s.kills / (2 + i * 2)) })) }],
    info: { name: pilot.name },
  };
}

const SYSTEM_NAMES: Record<number, string> = { 30_002_813: 'Tama', 30_002_809: 'Sujarento' };
const FIRST = ['Aurelio', 'Brynja', 'Cassian', 'Delphine', 'Emeric', 'Fiora', 'Gunnar', 'Helene'];
const LAST = ['Varga', 'Holloway', 'Ferreira', 'Okonkwo', 'Lindqvist', 'Moreau', 'Dragan'];
const bystanderName = (id: number) => `${FIRST[id % FIRST.length]} ${LAST[Math.floor(id / 7) % LAST.length]}`;
const isBystander = (id: number) => (id >= 2_100_000_000 && id < 2_100_001_000) || (id >= 2_105_000_000 && id < 2_107_000_000);

export async function installC3Local(page: Page) {
  await page.route('https://zkillboard.com/**', async (route) => {
    const url = new URL(route.request().url());
    const stats = /\/api\/stats\/characterID\/(\d+)\//.exec(url.pathname);
    if (stats) {
      const p = pilotById.get(Number(stats[1]));
      if (!p) return route.fallback();
      return json(route, zkillStats(p));
    }
    const list = /\/api\/(kills|losses)\/characterID\/(\d+)\//.exec(url.pathname);
    if (list) {
      const p = pilotById.get(Number(list[2]));
      if (!p) return route.fallback();
      return json(route, killList(p, list[1] as 'kills' | 'losses'));
    }
    return route.fallback();
  });

  await page.route('https://esi.evetech.net/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/(latest|dev|v\d+)\//, '/');
    const method = request.method();
    let body: unknown = null;
    try {
      body = method === 'POST' ? JSON.parse(request.postData() ?? 'null') : null;
    } catch {
      body = null;
    }
    if (path === '/universe/ids' && method === 'POST') {
      const characters = ((body as string[]) ?? []).flatMap((n) => {
        const p = pilotByName.get(n.toLowerCase());
        return p ? [{ id: p.id, name: p.name }] : [];
      });
      if (characters.length === 0) return route.fallback();
      return json(route, { characters });
    }
    if (path === '/characters/affiliation' && method === 'POST') {
      const ids = (body as number[]) ?? [];
      if (!ids.some((id) => pilotById.has(id))) return route.fallback();
      return json(route, ids.map((id) => {
        const p = pilotById.get(id);
        if (!p) return { character_id: id, corporation_id: 98_000_001 };
        const c = corpById.get(p.corpId)!;
        return { character_id: id, corporation_id: c.id, ...(c.allianceId ? { alliance_id: c.allianceId } : {}) };
      }));
    }
    if (path === '/universe/names' && method === 'POST') {
      const ids = (body as number[]) ?? [];
      const mine = (id: number) => (pilotById.has(id) && id !== ARDEN.id) || corpById.has(id) || allianceById.has(id) || isBystander(id) || SYSTEM_NAMES[id] !== undefined;
      if (!ids.some(mine)) return route.fallback();
      return json(route, ids.flatMap((id) => {
        if (SYSTEM_NAMES[id]) return [{ id, name: SYSTEM_NAMES[id], category: 'solar_system' }];
        const p = pilotById.get(id);
        if (p) return [{ id, name: p.name, category: 'character' }];
        if (isBystander(id)) return [{ id, name: bystanderName(id), category: 'character' }];
        const c = corpById.get(id);
        if (c) return [{ id, name: c.name, category: 'corporation' }];
        const a = allianceById.get(id);
        if (a) return [{ id, name: a.name, category: 'alliance' }];
        return [];
      }));
    }
    const charInfo = /^\/characters\/(\d+)$/.exec(path);
    if (charInfo && method === 'GET' && pilotById.has(Number(charInfo[1])) && Number(charInfo[1]) !== ARDEN.id) {
      const p = pilotById.get(Number(charInfo[1]))!;
      const c = corpById.get(p.corpId)!;
      return json(route, {
        name: p.name, corporation_id: c.id, ...(c.allianceId ? { alliance_id: c.allianceId } : {}),
        birthday: iso(Date.now() - p.ageMonths * 30.4 * DAY), bloodline_id: 5, race_id: 1, gender: 'male', security_status: p.security,
      });
    }
    const history = /^\/characters\/(\d+)\/corporationhistory$/.exec(path);
    if (history && pilotById.has(Number(history[1])) && Number(history[1]) !== ARDEN.id) {
      const p = pilotById.get(Number(history[1]))!;
      return json(route, [
        { corporation_id: p.corpId, record_id: 2, start_date: iso(Date.now() - Math.max(60, p.ageMonths * 10) * DAY) },
        { corporation_id: 1_000_009, record_id: 1, start_date: iso(Date.now() - p.ageMonths * 30.4 * DAY) },
      ]);
    }
    const corpInfo = /^\/corporations\/(\d+)$/.exec(path);
    if (corpInfo && method === 'GET' && corpById.has(Number(corpInfo[1])) && Number(corpInfo[1]) !== CORPORATION.id) {
      const c = corpById.get(Number(corpInfo[1]))!;
      return json(route, {
        name: c.name, ticker: c.ticker, ceo_id: PILOTS[0].id, creator_id: PILOTS[0].id, member_count: 40 + (c.id % 90),
        tax_rate: 0.1, date_founded: '2019-03-14T10:00:00Z', ...(c.allianceId ? { alliance_id: c.allianceId } : {}),
      });
    }
    return route.fallback();
  });
}

const dRow = (id: number, name: string, type: string, distance: string) => `${id}\t${name}\t${type}\t${distance}`;
const STARGATE = 29_627;
export const DSCAN = [
  dRow(35825, 'Ainsan - Lantern Works', 'Raitaru', '38 km'),
  dRow(22548, 'Rock Biter', 'Mackinaw', '12 km'),
  dRow(22544, 'Deep Ore', 'Hulk', '9 km'),
  dRow(22544, 'Quiet Drill', 'Hulk', '14 km'),
  dRow(22544, 'Stone Choir', 'Hulk', '17 km'),
  dRow(28606, 'Mother Lode', 'Orca', '21 km'),
  dRow(33475, 'Tractor One', 'Mobile Tractor Unit', '6 km'),
  dRow(35835, 'Ainsan - Moon Garden', 'Athanor', '412 km'),
  dRow(35835, 'Ainsan - Ember Drill', 'Athanor', '640 km'),
  dRow(35835, 'Ainsan - Quiet Field', 'Athanor', '905 km'),
  dRow(35835, 'Ainsan - Copper Vein', 'Athanor', '1,210 km'),
  dRow(35835, 'Ainsan - North Reach', 'Athanor', '1,880 km'),
  dRow(35835, 'Ainsan - Salt Basin', 'Athanor', '2,340 km'),
  dRow(16240, 'Hullbreaker', 'Catalyst', '33 km'),
  dRow(16240, 'Hullbreaker II', 'Catalyst', '36 km'),
  dRow(16240, 'Hullbreaker III', 'Catalyst', '41 km'),
  dRow(4310, 'Last Call', 'Tornado', '58 km'),
  dRow(STARGATE, 'Talidal', 'Stargate (Amarr System)', '14 AU'),
  dRow(STARGATE, 'Moro', 'Stargate (Amarr System)', '19 AU'),
].join('\n');

const sc = (ore: string, units: string, volume: string, isk: string, dist: string) => `${ore}\t${units}\t${volume} m3\t${isk} ISK\t${dist}`;
export const SURVEY = [
  'Brimful Zeolites',
  sc('Brimful Zeolites', '31,420', '4,713', '1,884,000.00', '11 km'),
  sc('Brimful Zeolites', '28,960', '4,344', '1,737,000.00', '14 km'),
  sc('Brimful Zeolites', '26,115', '3,917', '1,566,000.00', '16 km'),
  sc('Brimful Zeolites', '24,880', '3,732', '1,492,000.00', '18 km'),
  sc('Brimful Zeolites', '22,340', '3,351', '1,340,000.00', '21 km'),
  sc('Brimful Zeolites', '19,775', '2,966', '1,186,000.00', '24 km'),
  sc('Brimful Zeolites', '17,200', '2,580', '1,032,000.00', '27 km'),
  sc('Brimful Zeolites', '14,530', '2,179', '871,000.00', '31 km'),
  sc('Brimful Zeolites', '9,860', '1,479', '591,000.00', '35 km'),
  'Zeolites',
  sc('Zeolites', '18,400', '2,760', '552,000.00', '12 km'),
  sc('Zeolites', '15,320', '2,298', '459,000.00', '19 km'),
  sc('Zeolites', '11,090', '1,663', '332,000.00', '26 km'),
  sc('Zeolites', '8,240', '1,236', '247,000.00', '33 km'),
  sc('Zeolites', '5,175', '776', '155,000.00', '38 km'),
].join('\n');

export const SKILLS = [
  'Fleet Command III', 'Mining Director IV', 'Mining Foreman V', 'Exhumers V', 'Mining Upgrades V',
  'Astrogeology V', 'Ice Harvesting V', 'Gas Cloud Harvesting IV', 'Industrial Command Ships IV', 'Mining Barge V',
  'Mining Frigate IV', 'Leadership V', 'Wing Command III', 'Armored Command V', 'Information Command IV',
  'Shield Management V', 'Spaceship Command V', 'Reprocessing V', 'Reprocessing Efficiency IV', 'Scrapmetal Processing IV',
  'Science V', 'Laboratory Operation IV', 'Mass Production IV', 'Advanced Mass Production III', 'Advanced Industry V',
].join('\n');

export const BLUEPRINTS = [
  'Large Shield Extender II Blueprint',
  'Medium Shield Booster II Blueprint',
  'Drone Damage Amplifier II Blueprint',
  'Ballistic Control System II Blueprint',
].join('\n');

export const INVENTORY = [
  ["Agency 'Hardshell' TB5 Dose II", 1],
  ["Agency 'Pyrolancea' DB5 Dose II", 1],
  ['Agency Support Drop', 2],
  ['Alignment Sequencer', 3600],
  ['Barren Command Center', 1],
  ['Coherent Asteroid Mining Crystal Type A II', 2],
  ['Coherent Asteroid Mining Crystal Type A II', 1],
  ['Coherent Asteroid Mining Crystal Type A II', 1],
  ['Compressed Bitumens', 15891],
  ['Compressed Brimful Bitumens', 675],
  ['Compressed Brimful Zeolites', 27454],
  ['Compressed Brimful Zeolites', 76077],
  ['Compressed Coesite', 57683],
  ['Compressed Sylvite', 18515],
  ['Compressed Zeolites', 69954],
  ['CSM 21 Voter Background', 1],
  ['Datacore - High Energy Physics', 2],
  ['Datacore - Mechanical Engineering', 4],
  ['Enforcer - Frigate Crate', 1],
  ['Enforcer - Frigate Skill Crate', 2],
  ['Fermionic Sequencer', 2400],
  ['Festival Launcher', 1],
  ['Hammerhead I', 3],
].map(([n, q]) => `${n}\t${q}`).join('\n');

const SURVEY_STORE_STUB = `
import { parseSurveyScan } from '/src/engine/survey/parseScan.ts';
import { MAX_SCAN_TEXT } from '/src/features/survey/scanResult.ts';
export { MAX_SCAN_TEXT };
export const SURVEY_SCANS_COLLECTION = 'surveyScans';
export const SURVEY_TAX_COLLECTION = 'surveyTax';
export const SURVEY_IGNORES_COLLECTION = 'surveyIgnores';
export const SURVEY_INFO_COLLECTION = 'surveyInfo';
export const MAX_TAX_NAME = 100;
export const MAX_LOCATION_NAME = 120;
export const MAX_SURVEY_NOTES = 1000;
export const MAX_SCAN_BY = 100;
export const SURVEY_DETAILS_TTL_MS = 300000;
const surveys = new Map();
export function forgetSurveyCache() {}
export async function startSurvey(input) {
  const id = Array.from({ length: 10 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
  const expiresAt = Date.now() + 7 * 86400000;
  const p = input.prefill ?? {};
  surveys.set(id, { expiresAt, owner: input.owner?.ownerName ?? null, tax: p.tax ?? null, info: p.location || p.notes ? { location: p.location ?? null, notes: p.notes ?? '' } : null, scans: [], ignored: new Set() });
  return { id, url: 'https://neocomdesk.com/s/' + id, expiresAt };
}
export async function addSurveyScan(input) {
  const s = surveys.get(input.id);
  const rocks = parseSurveyScan(input.text) ?? [];
  s.scans.push({ id: 'scan' + s.scans.length, at: Date.now(), rocks, ...(input.by ? { by: input.by } : {}) });
}
export async function finishSurvey(input) {
  const s = surveys.get(input.id);
  s.scans.push({ id: 'scan' + s.scans.length, at: Date.now(), rocks: [] });
}
export async function setSurveyTax(input) { surveys.get(input.id).tax = { name: input.name, pct: input.pct }; }
export async function setSurveyInfo(input) { surveys.get(input.id).info = { location: input.location, notes: input.notes }; }
export async function setSurveyOwner(input) { surveys.get(input.id).owner = input.owner; }
export async function setSurveyScanIgnored(input) { const s = surveys.get(input.id); if (input.ignored) s.ignored.add(input.scanId); else s.ignored.delete(input.scanId); }
function result(s) {
  return { ok: true, scans: [...s.scans], expiresAt: s.expiresAt, owner: s.owner, tax: s.tax, info: s.info, ignored: new Set(s.ignored) };
}
export async function loadSurvey(id) {
  const s = surveys.get(id);
  return s ? result(s) : { ok: false, reason: 'not-found' };
}
export async function loadSurveyCached(id) { return loadSurvey(id); }
`;

export async function installSurveyStub(page: Page) {
  await page.route('**/src/features/survey/surveyStore.ts*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/javascript', body: SURVEY_STORE_STUB })
  );
}

export const LOWERED: Record<string, number> = { 'Fleet Command': 2, 'Mining Director': 3, 'Mining Foreman': 4, Exhumers: 3, 'Mining Upgrades': 4, Astrogeology: 4, 'Ice Harvesting': 4, 'Gas Cloud Harvesting': 3, 'Industrial Command Ships': 3, 'Mining Barge': 4, 'Mining Frigate': 3, Leadership: 4, 'Wing Command': 2, 'Armored Command': 4, 'Information Command': 3, 'Shield Management': 4, 'Spaceship Command': 4, Reprocessing: 4, 'Reprocessing Efficiency': 3, 'Scrapmetal Processing': 3, Science: 4, 'Laboratory Operation': 3, 'Mass Production': 3, 'Advanced Mass Production': 2, 'Advanced Industry': 4 };
