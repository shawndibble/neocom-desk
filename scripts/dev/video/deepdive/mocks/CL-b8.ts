/**
 * CL-B8: Vetting for the B8 tutorial clip. A full report for one applicant (Seren Valdrake, with a declared alt)
 * on top of D13's queue; every other vetting read falls back to D13-vetting. Read-only except the decision.
 */
import type { Page } from '@playwright/test';
import { hideSandboxNoise } from '../../recorder';
import { openWorld } from '../world';
import { portraitSvg } from '../portraits';
import { installHalcyonEsi } from './D13-esi';
import { installCallables } from './D13-callables';
import { vettingAnswer } from './D13-vetting';
import { VETTING_CHECKS } from '../../../../../functions/src/vettingEngine';
import type {
  VettingEvidence,
  VettingFlag,
  VettingOverview,
  VettingParty,
  VettingRawPage,
  VettingRawRow,
  VettingReview,
  VettingSignOffView,
} from '../../../../../functions/src/vettingEngine';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const NOW = Date.now();
const iso = (daysAgo: number, h = 0) => new Date(NOW - daysAgo * DAY - h * HOUR).toISOString();
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

export const SEREN = { id: 94_000_101, name: 'Seren Valdrake' };
const IVO = { id: 94_000_102, name: 'Ivo Valdrake' };
const MIRELLE = { id: 94_000_177, name: 'Mirelle Okkan' };
const KESTREL = { id: 93_100_003, name: 'Kestrel Vane' };
const BLACKWATER = { id: 93_100_001, name: 'Blackwater Reavers' };

const PARTIES: VettingParty[] = [
  { id: BLACKWATER.id, name: BLACKWATER.name, category: 'corporation' },
  { id: 93_100_002, name: 'Nyx Brigade', category: 'alliance' },
  { id: KESTREL.id, name: KESTREL.name, category: 'character', corporationId: BLACKWATER.id },
  { id: MIRELLE.id, name: MIRELLE.name, category: 'character', corporationId: 92_000_004 },
  { id: 92_000_001, name: 'Hedion Haulers', category: 'corporation' },
  { id: 92_000_002, name: 'Sebiestor Salvage', category: 'corporation' },
  { id: 92_000_003, name: 'Pator Mining Co', category: 'corporation' },
  { id: 92_000_004, name: 'Ashen Wake Logistics', category: 'corporation' },
  { id: 92_000_005, name: 'Dustline Prospectors', category: 'corporation' },
  { id: 92_000_006, name: 'Coldharbor Ventures', category: 'corporation' },
];

const ISK_ROWS: VettingEvidence[] = [
  { characterId: IVO.id, at: iso(4, 3), partyId: KESTREL.id, what: 'player_donation', amount: 150_000_000 },
  { characterId: IVO.id, at: iso(11, 6), partyId: KESTREL.id, what: 'player_donation', amount: 220_000_000 },
  { characterId: SEREN.id, at: iso(19, 2), partyId: BLACKWATER.id, what: 'player_donation', amount: -60_000_000 },
];
const UNDECLARED_ROWS: VettingEvidence[] = [
  { characterId: SEREN.id, at: iso(2, 5), partyId: MIRELLE.id, what: 'item_exchange', amount: 48_500_000 },
  { characterId: SEREN.id, at: iso(6, 1), partyId: MIRELLE.id, what: 'item_exchange', amount: 112_000_000 },
  { characterId: IVO.id, at: iso(9, 4), partyId: MIRELLE.id, what: 'courier', amount: 9_000_000 },
  { characterId: SEREN.id, at: iso(14, 2), partyId: MIRELLE.id, what: 'item_exchange', amount: 31_750_000 },
  { characterId: SEREN.id, at: iso(21, 7), partyId: MIRELLE.id, what: 'player_trading', amount: 6_200_000 },
];

const FLAGS: VettingFlag[] = [
  {
    check: 'watchlistIsk', severity: 'critical', characterIds: [SEREN.id, IVO.id],
    facts: { received: 370_000_000, sent: 60_000_000, rows: 3, partyId: KESTREL.id }, evidence: ISK_ROWS, evidenceTotal: 3,
  },
  {
    check: 'undeclaredCharacter', severity: 'warning', characterIds: [SEREN.id, IVO.id],
    facts: { partyId: MIRELLE.id, rows: 5 }, evidence: UNDECLARED_ROWS, evidenceTotal: 5,
  },
  { check: 'corpHopping', severity: 'warning', characterIds: [SEREN.id], facts: { joined: 5 }, evidence: [], evidenceTotal: 0 },
  { check: 'cynoNoCapital', severity: 'warning', characterIds: [IVO.id], facts: { level: 4 }, evidence: [], evidenceTotal: 0 },
];

const state = { decided: false };

function overview(): VettingOverview {
  const base = vettingAnswer('getVettingOverviewCallable', {}) as VettingOverview;
  const settings = { ...base.settings, signOffs: { application: 2, promotion: 2 } };
  const reviews = base.reviews.map((r, i) => {
    if (i !== 0) return { ...r, needed: r.kind === 'application' ? 2 : r.needed };
    return {
      ...r, pilot: { characterId: SEREN.id, name: SEREN.name, corporationName: 'Dustline Prospectors' },
      characters: 2, flags: 4, worst: 'critical' as const, signed: state.decided ? 2 : 1, needed: 2,
      yours: !state.decided, readAt: NOW - 3 * HOUR, createdAt: NOW - 5 * HOUR,
      ...(state.decided ? { state: 'accepted' as const, decidedAt: Date.now() } : {}),
    };
  });
  return { ...base, settings, reviews };
}

function review(reviewId: string): VettingReview {
  const base = vettingAnswer('openVettingReviewCallable', { reviewId }) as VettingReview;
  if (reviewId !== 'rev1') return { ...base, needed: base.kind === 'application' ? 2 : base.needed };
  const summary = overview().reviews[0]!;
  const signOffs: VettingSignOffView[] = [
    { characterId: 91_000_031, name: 'Halvard Reeve', you: false, at: NOW - 2 * HOUR, decision: 'yes' } as VettingSignOffView,
    ...(state.decided ? [{ characterId: 90_000_001, name: 'Arden Kessil', you: true, at: Date.now(), decision: 'yes' } as VettingSignOffView] : []),
  ];
  return {
    ...base,
    ...summary,
    note: 'Two characters: Seren flies, Ivo hauls and lights. Looking for steady moon ops and a quieter home.',
    answers: [
      { questionId: 'q1', label: 'Why do you want to join?', answer: 'Steady moon income and a crew that undocks together.' },
      { questionId: 'q2', label: 'What time zone do you play in?', answer: 'EU evenings, some weekend mornings' },
    ],
    reportCharacters: [
      { characterId: SEREN.id, name: SEREN.name, corporationId: 92_000_005, corporationName: 'Dustline Prospectors', birthday: iso(1_460), skillPoints: 61_400_000, corporations: 9, missing: [] },
      { characterId: IVO.id, name: IVO.name, corporationId: 92_000_005, corporationName: 'Dustline Prospectors', birthday: iso(820), skillPoints: 18_900_000, corporations: 4, missing: [] },
    ],
    parties: PARTIES,
    assessment: {
      flags: FLAGS,
      checks: VETTING_CHECKS.map((check) => ({ check, state: FLAGS.some((f) => f.check === check) ? ('flag' as const) : ('clear' as const), missingFor: [] })),
    },
    signOffs,
    log: [
      { at: NOW - 5 * HOUR, characterId: SEREN.id, name: SEREN.name, action: 'started' },
      { at: NOW - 3 * HOUR, characterId: SEREN.id, name: SEREN.name, action: 'shared' },
    ] as VettingReview['log'],
    deleteAt: NOW + 30 * DAY,
    rawCounts: { wallet: 18, contact: 12, mail: 12, contract: 14, skills: 12, history: 12 },
  };
}

function rawRows(reviewId: string, source: string): VettingRawPage {
  const base = vettingAnswer('getVettingRawRowsCallable', { reviewId, source }) as VettingRawPage;
  if (reviewId !== 'rev1') return base;
  const filler = (i: number): VettingRawRow => {
    const who = i % 3 === 0 ? IVO.id : SEREN.id;
    const party = PARTIES[4 + (i % 6)]!.id;
    if (source === 'wallet') return { characterId: who, at: iso(1 + i * 1.7, i % 5), what: i % 4 === 0 ? 'player_trading' : 'player_donation', partyId: party, amount: (i % 2 ? -1 : 1) * (2_500_000 + i * 1_350_000) };
    return { characterId: who, at: iso(1 + i * 2.3, i % 5), what: i % 3 ? 'item_exchange' : 'courier', partyId: party, status: 'finished', amount: 4_000_000 + i * 2_100_000 };
  };
  if (source === 'wallet') {
    const rows = [...ISK_ROWS, ...UNDECLARED_ROWS.filter((r) => r.what === 'player_trading'), ...Array.from({ length: 14 }, (_, i) => filler(i))];
    rows.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
    return { ...base, rows: rows.map((r) => ({ ...r })), parties: PARTIES };
  }
  if (source === 'contract') {
    const rows: VettingRawRow[] = [...UNDECLARED_ROWS.filter((r) => r.what !== 'player_trading').map((r) => ({ ...r, status: 'finished' })), ...Array.from({ length: 10 }, (_, i) => filler(i))];
    rows.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
    return { ...base, rows, parties: PARTIES };
  }
  return { ...base, parties: PARTIES };
}

function answer(action: string, data: Record<string, unknown>): unknown | undefined {
  switch (action) {
    case 'getVettingOverviewCallable':
      return overview();
    case 'openVettingReviewCallable':
      return review(String(data.reviewId));
    case 'getVettingRawRowsCallable':
      return rawRows(String(data.reviewId), String(data.source));
    case 'decideVettingReviewCallable':
      state.decided = true;
      return review(String(data.reviewId));
    case 'saveVettingSettingsCallable':
      return overview();
    default:
      return vettingAnswer(action, data);
  }
}

export async function openB8(page: Page, path: string): Promise<void> {
  state.decided = false;
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await openWorld(page, path, {
    active: 'arden',
    warm: false,
    before: async (p) => {
      await installHalcyonEsi(p);
      await installCallables(p);
      const names: Record<number, string> = { 94_000_001: 'Aldric Thorne', 94_000_002: 'Brisa Quell', 94_000_003: 'Corvin Ash', 94_000_004: 'Dessa Moor', 94_000_005: 'Elio Frane', 94_000_006: 'Fenna Roux', 94_000_007: 'Garr Bellamy', 94_000_008: 'Hollis Wren', 91_000_031: 'Halvard Reeve' };
      for (const party of [SEREN, IVO, MIRELLE, KESTREL, ...PARTIES]) names[party.id] = party.name;
      await p.route('https://images.evetech.net/**', async (route) => {
        const m = /^\/(characters|corporations|alliances)\/(\d+)\//.exec(new URL(route.request().url()).pathname);
        const id = Number(m?.[2]);
        if (!m || id < 91_000_000 || id >= 96_000_000) return route.fallback();
        await route.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: portraitSvg(names[id] ?? 'Pilot', m[1] as 'characters', id) });
      });
      await p.route('**/vettingCall', async (route) => {
        const request = route.request();
        if (request.method() === 'OPTIONS') return route.fallback();
        const body = (request.postDataJSON() as { data?: { action?: string; data?: Record<string, unknown> } } | null)?.data;
        const result = body?.action === undefined ? undefined : answer(body.action, body.data ?? {});
        if (result === undefined) return route.fallback();
        await route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ result }) });
      });
      await p.addInitScript(() => {
        const swap = (node: Node) => {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          for (let c = walker.nextNode(); c; c = walker.nextNode()) {
            const text = c.nodeValue ?? '';
            if (text.includes(location.origin)) c.nodeValue = text.split(location.origin).join('https://neocomdesk.com');
          }
        };
        new MutationObserver((records) => {
          for (const r of records) {
            if (r.type === 'characterData') swap(r.target);
            else r.addedNodes.forEach((a) => swap(a));
          }
        }).observe(document, { childList: true, subtree: true, characterData: true });
      });
    },
  });
}
