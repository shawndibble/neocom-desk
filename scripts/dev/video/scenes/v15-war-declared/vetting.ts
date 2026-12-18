import type { Page } from '@playwright/test';
import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';
import { CORS } from '../../world/firebaseRoutes';
import { worldNow } from '../../world/clock';
import { ARDEN, MIRA } from '../../world/cast';
import {
  assessVetting,
  type VettingInput,
  type VettingOverview,
  type VettingParty,
  type VettingRawPage,
  type VettingRawRow,
  type VettingReview,
  type VettingReviewSummary,
  type VettingSettings,
} from '../../../../../functions/src/vettingEngine';
import { parseZkillList } from '../../../../../functions/src/vettingZkill';
import {
  ALLIANCES,
  ASHFALL,
  CORPS,
  HFIND,
  IMPERIAL_ACADEMY,
  ITHC,
  NELL,
  PEOPLE,
  SCHOOL_OF_APPLIED_KNOWLEDGE,
  T0,
} from './data';
import { nellKills } from './kills';

export const vettingState = { watchlist: [] as VettingSettings['watchlist'] };

export function resetVettingState(): void {
  vettingState.watchlist = [];
}

const settings = (): VettingSettings => ({
  on: true,
  watchlist: vettingState.watchlist,
  signOffs: { application: 1, promotion: 2 },
  welcome:
    'Welcome to Halcyon Forge. Add every character you fly, then share them with a recruiter.',
  contact: ARDEN.name,
  questions: [{ id: 'q1', label: 'Why do you want to join?', required: true }],
  minimums: { ageDays: 30, skillPoints: 5_000_000, characters: 1 },
  rejection: { wording: 'rejected', showReason: false },
  inviteOnly: false,
  notifyReviewers: true,
  mailDecision: true,
});

const REVIEW_ID = 'rev-nell';

const parties = (): VettingParty[] => [
  { id: MIRA.id, name: MIRA.name, category: 'character' },
  { id: ASHFALL.id, name: ASHFALL.name, category: 'corporation' },
  { id: ITHC.id, name: ITHC.name, category: 'alliance' },
  { id: HFIND.id, name: HFIND.name, category: 'corporation' },
];

const shownParties = (): VettingParty[] => [
  ...parties(),
  { id: IMPERIAL_ACADEMY.id, name: IMPERIAL_ACADEMY.name, category: 'corporation' },
  {
    id: SCHOOL_OF_APPLIED_KNOWLEDGE.id,
    name: SCHOOL_OF_APPLIED_KNOWLEDGE.name,
    category: 'corporation',
  },
];

function assessment() {
  const now = worldNow();
  const kills = parseZkillList(nellKills(), NELL.id, 'kill', now).map((row) => row.kill);
  const input: VettingInput = {
    now,
    characters: [
      {
        characterId: NELL.id,
        name: NELL.name,
        corporationId: NELL.corpId,
        birthday: new Date(T0 - 410 * DAY_MS).toISOString(),
        skillPoints: 21_300_000,
        history: [
          {
            corporationId: IMPERIAL_ACADEMY.id,
            startDate: new Date(T0 - 395 * DAY_MS).toISOString(),
          },
          {
            corporationId: SCHOOL_OF_APPLIED_KNOWLEDGE.id,
            startDate: new Date(T0 - 410 * DAY_MS).toISOString(),
          },
        ],
        dealings: [],
        skills: [],
        kills,
        missing: [],
      },
    ],
    parties: parties().map(({ id, name, category }) => ({ id, name, category })),
    watchlist: vettingState.watchlist.map((entry) => entry.id),
    own: { corporationId: HFIND.id },
  };
  return assessVetting(input);
}

function summary(): VettingReviewSummary {
  const found = assessment();
  return {
    id: REVIEW_ID,
    kind: 'application',
    state: 'open',
    pilot: { characterId: NELL.id, name: NELL.name, corporationName: IMPERIAL_ACADEMY.name },
    characters: 1,
    flags: found.flags.length,
    ...(found.flags.length > 0
      ? { worst: found.flags.some((f) => f.severity === 'critical') ? 'critical' : 'warning' }
      : {}),
    missing: 0,
    signed: 0,
    needed: 1,
    yours: true,
    readAt: worldNow() - 3 * HOUR_MS,
    createdAt: worldNow() - 5 * DAY_MS,
    decidedAt: null,
  };
}

const decided = (
  id: string,
  name: string,
  state: 'accepted' | 'rejected',
  days: number
): VettingReviewSummary => ({
  id,
  kind: 'application',
  state,
  pilot: { characterId: 95_400_000 + days, name, corporationName: 'Hedion University' },
  characters: 1,
  flags: 0,
  missing: 0,
  signed: 1,
  needed: 1,
  yours: false,
  readAt: worldNow() - (days + 1) * DAY_MS,
  createdAt: worldNow() - (days + 3) * DAY_MS,
  decidedAt: worldNow() - days * DAY_MS,
});

const overview = (): VettingOverview => ({
  settings: settings(),
  canConfigure: true,
  reviews: [
    summary(),
    decided('rev-old1', 'Corin Walsh', 'accepted', 30),
    decided('rev-old2', 'Mattis Rook', 'rejected', 44),
  ],
  invites: [],
});

function review(): VettingReview {
  const base = summary();
  return {
    ...base,
    corporationId: HFIND.id,
    note: 'Looking for a quiet industrial corp. Mostly mining and hauling in Khanid.',
    answers: [
      {
        questionId: 'q1',
        label: 'Why do you want to join?',
        answer: 'Steady income and a friendly crew.',
      },
    ],
    barred: false,
    reportCharacters: [
      {
        characterId: NELL.id,
        name: NELL.name,
        corporationId: NELL.corpId,
        corporationName: IMPERIAL_ACADEMY.name,
        birthday: new Date(T0 - 410 * DAY_MS).toISOString(),
        skillPoints: 21_300_000,
        corporations: 2,
        missing: [],
      },
    ],
    parties: shownParties(),
    assessment: assessment(),
    signOffs: [],
    log: [
      { at: base.createdAt, characterId: NELL.id, name: NELL.name, action: 'started' },
      { at: base.createdAt + HOUR_MS, characterId: NELL.id, name: NELL.name, action: 'shared' },
    ],
    deleteAt: worldNow() + 20 * DAY_MS,
    rawCounts: {
      wallet: 0,
      contact: 0,
      mail: 0,
      contract: 0,
      skills: 0,
      history: 2,
      kills: parseZkillList(nellKills(), NELL.id, 'kill', worldNow()).length,
    },
  };
}

function rawRows(source: string): VettingRawPage {
  const now = worldNow();
  const kills = parseZkillList(nellKills(), NELL.id, 'kill', now).map((row) => row.raw);
  const rows: VettingRawRow[] =
    source === 'kills'
      ? kills
      : source === 'history'
        ? [
            {
              characterId: NELL.id,
              at: new Date(T0 - 395 * DAY_MS).toISOString(),
              what: '',
              corporationId: IMPERIAL_ACADEMY.id,
              joined: new Date(T0 - 395 * DAY_MS).toISOString(),
              left: null,
            },
            {
              characterId: NELL.id,
              at: new Date(T0 - 410 * DAY_MS).toISOString(),
              what: '',
              corporationId: SCHOOL_OF_APPLIED_KNOWLEDGE.id,
              joined: new Date(T0 - 410 * DAY_MS).toISOString(),
              left: new Date(T0 - 395 * DAY_MS).toISOString(),
            },
          ]
        : [];
  return {
    reviewId: REVIEW_ID,
    source: source as VettingRawPage['source'],
    rows,
    parties: shownParties(),
    next: null,
  };
}

const named = (name: string) => {
  const lower = name.trim().toLowerCase();
  const alliance = ALLIANCES.find((a) => a.name.toLowerCase() === lower);
  if (alliance) return { id: alliance.id, name: alliance.name, category: 'alliance' as const };
  const corp = CORPS.find((c) => c.name.toLowerCase() === lower);
  if (corp) return { id: corp.id, name: corp.name, category: 'corporation' as const };
  const person = PEOPLE.find((p) => p.name.toLowerCase() === lower);
  return person ? { id: person.id, name: person.name, category: 'character' as const } : null;
};

function answer(action: string, data: Record<string, unknown>): unknown | undefined {
  switch (action) {
    case 'getVettingOverviewCallable':
      return overview();
    case 'openVettingReviewCallable':
      return review();
    case 'getVettingRawRowsCallable':
      return rawRows(String(data.source));
    case 'saveVettingSettingsCallable': {
      const patch = (data.patch ?? {}) as { addWatchNames?: string[]; removeWatch?: number[] };
      for (const name of patch.addWatchNames ?? []) {
        const hit = named(name);
        if (hit && !vettingState.watchlist.some((w) => w.id === hit.id))
          vettingState.watchlist = [...vettingState.watchlist, hit];
      }
      if (patch.removeWatch)
        vettingState.watchlist = vettingState.watchlist.filter(
          (w) => !patch.removeWatch!.includes(w.id)
        );
      return overview();
    }
    default:
      return undefined;
  }
}

export async function installVetting(page: Page): Promise<void> {
  resetVettingState();
  await page.route('**/vettingCall', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fallback();
    const body = (
      request.postDataJSON() as {
        data?: { action?: string; data?: Record<string, unknown> };
      } | null
    )?.data;
    const result = body?.action === undefined ? undefined : answer(body.action, body.data ?? {});
    if (result === undefined) {
      console.log('UNANSWERED VETTING', body?.action);
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify({ result }),
    });
  });
}
