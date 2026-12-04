import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@/lib/age';
import type { PilotStats } from '@/lib/zkillboard';
import type { KillmailEntry } from './killmailFeed';
import type { CorpKillmailsFeed, CorpKillsFeed } from './corpFeeds';
import { corpKills } from './corpOpsModels';
import type { BuildContext, Feeds } from './types';

const t = (key: string, options?: Record<string, unknown>) =>
  options && Object.keys(options).length ? `${key}${JSON.stringify(options)}` : key;
const ctx: BuildContext = {
  t,
  now: 0,
  activeCharacterId: 1,
  scopeAll: false,
  notTrainingAlert: false,
  range: 30,
};

const STATS: PilotStats = {
  kills: 1284,
  losses: 312,
  iskDestroyed: 900,
  iskLost: 100,
  iskEfficiency: 0.9,
  soloKills: 0,
  dangerRatio: null,
  gangRatio: null,
  topShips: [],
  memberCount: null,
};

function feeds(over: Partial<CorpKillsFeed> = {}, loading = false): Feeds {
  return {
    corpKills: {
      loading,
      error: false,
      data: {
        readable: true,
        needsReauth: false,
        fetchedAt: new Date(0),
        fromCache: false,
        corporationId: 98000001,
        stats: STATS,
        failed: null,
        ...over,
      },
    },
  };
}

describe('corpKills', () => {
  it('shows kills, losses and ISK efficiency, and opens the corporation in Public info', () => {
    const view = corpKills(feeds(), ctx);
    expect(view.to).toBe('/corp?info=corporation-98000001');
    expect(view.number.value).toBe('1,284');
    expect(view.number.secondary?.text).toContain('"losses":"312"');
    expect(view.number.secondary?.text).toContain('"efficiency":"90%"');
    expect(view.number.notes).toEqual(['overview.widgets.corpKills.allTime']);
    expect(view.status.isEmpty).toBe(false);
  });

  it('shows an unknown efficiency when no ISK moved', () => {
    const view = corpKills(feeds({ stats: { ...STATS, iskEfficiency: null } }), ctx);
    expect(view.number.secondary?.text).toContain('"efficiency":"—"');
  });

  it('degrades zKillboard being down to a note, not an error', () => {
    const view = corpKills(feeds({ stats: null, failed: 'offline' }), ctx);
    expect(view.status.error).toBe(false);
    expect(view.status.isEmpty).toBe(true);
    expect(view.emptyMessage).toBe('overview.widgets.corpKills.unavailable');
    expect(view.to).toBe('/corp?info=corporation-98000001');
  });

  it('says so when zKillboard has no history for the corporation', () => {
    const view = corpKills(feeds({ stats: null }), ctx);
    expect(view.status.isEmpty).toBe(true);
    expect(view.emptyMessage).toBe('overview.widgets.corpKills.empty');
  });

  it('notes an NPC corporation instead of asking zKillboard', () => {
    const view = corpKills(feeds({ readable: false, corporationId: 1000125, stats: null }), ctx);
    expect(view.emptyMessage).toBe('overview.widgets.corpKills.npc');
    expect(view.to).toBeNull();
  });

  it('is loading before the feed lands', () => {
    const view = corpKills({ corpKills: { loading: true, error: false, data: null } }, ctx);
    expect(view.status.loading).toBe(true);
  });
});

describe('corpKills per-size charts', () => {
  const NOW = Date.parse('2026-11-30T12:00:00Z');
  const at = { ...ctx, now: NOW };
  const mail = (
    killmailId: number,
    daysAgo: number,
    side: 'kill' | 'loss',
    flownTypeId: number | null = 587
  ): KillmailEntry => ({
    killmailId,
    side,
    timeMs: NOW - daysAgo * DAY_MS,
    systemId: 30000142,
    shipTypeId: 670,
    flownTypeId,
    value: 1_000_000,
  });
  const killmails = (entries: KillmailEntry[], reachesBackTo: number | null = null) => ({
    entries,
    reachesBackTo,
    typeNames: new Map([[587, 'Rifter']]),
    systemNames: new Map([[30000142, 'Jita']]),
  });
  const mailsFeed = (
    mails: ReturnType<typeof killmails> | null,
    failed: CorpKillmailsFeed['failed'] = null
  ): Feeds['corpKillmails'] => ({
    loading: false,
    error: false,
    data: {
      readable: true,
      needsReauth: false,
      fetchedAt: new Date(0),
      fromCache: false,
      corporationId: 98000001,
      killmails: mails,
      failed,
    },
  });
  const withMails = (entries: KillmailEntry[], reachesBackTo: number | null = null) => ({
    ...feeds(),
    corpKillmails: mailsFeed(killmails(entries, reachesBackTo)),
  });

  it('draws the all-time ISK efficiency ring at Small, from the totals the Table holds', () => {
    const small = corpKills(withMails([]), at).charts?.S;
    if (small?.kind !== 'ring') throw new Error('ring');
    expect(small.fraction).toBe(0.9);
    expect(small.note).toBe(
      'overview.widgets.corpKills.allTime widgetCharts.corpKills.none{"count":30}'
    );
  });

  it('draws weekly kills and losses at Medium for the last 30 days', () => {
    const medium = corpKills(
      withMails([mail(1, 1, 'kill'), mail(2, 2, 'loss'), mail(3, 40, 'kill')]),
      at
    ).charts?.M;
    if (medium?.kind !== 'bars') throw new Error('bars');
    expect(medium.gains).toBe(true);
    expect(medium.values.slice(-2)).toEqual([1, -1]);
    expect(medium.values.reduce((total, v) => total + Math.abs(v), 0)).toBe(2);
  });

  it('draws the punchcard at Large with the latest killmails below, and top ships at Full', () => {
    const view = corpKills(withMails([mail(1, 1, 'kill'), mail(2, 2, 'loss')]), at);
    expect(view.charts?.L?.kind).toBe('punchcard');
    expect(view.charts?.F?.kind).toBe('punchcard');
    expect(view.belowTables?.L?.columns.map((c) => c.key)).toEqual([
      'ship',
      'system',
      'value',
      'side',
      'when',
    ]);
    expect(view.belowTables?.F?.rows.map((r) => r.key)).toEqual(['587']);
    expect(view.table?.columns.map((c) => c.key)).toEqual(['kills', 'losses', 'efficiency']);
  });

  it('says when zKillboard reached back fewer than 30 days', () => {
    const view = corpKills(withMails([mail(1, 1, 'kill')], NOW - 3 * DAY_MS), at);
    expect(view.charts?.M?.note).toContain(
      'widgetCharts.common.kills.partly{"count":30,"covered":3}'
    );
  });

  it('draws the ring at every size, noting none, while the killmails load or when none fall in 30 days', () => {
    expect(Object.keys(corpKills(feeds(), at).charts ?? {})).toEqual(['S', 'M', 'L', 'F']);
    const loading = { ...feeds(), corpKillmails: { loading: true, error: false, data: null } };
    const view = corpKills(loading, at);
    expect(view.number.value).toBe('1,284');
    expect(view.charts?.L?.note).toBe(
      'overview.widgets.corpKills.allTime widgetCharts.corpKills.none{"count":30}'
    );
    expect(Object.keys(corpKills(withMails([mail(1, 45, 'kill')]), at).charts ?? {})).toEqual([
      'S',
      'M',
      'L',
      'F',
    ]);
  });

  it('says the killmail lists failed rather than drawing nothing', () => {
    const view = corpKills({ ...feeds(), corpKillmails: mailsFeed(null, 'rate-limited') }, at);
    expect(view.charts?.S?.note).toBe('overview.widgets.corpKills.allTime');
    expect(view.charts?.M?.note).toBe(
      'overview.widgets.corpKills.allTime widgetCharts.corpKills.failed'
    );
  });

  it('lists a killmail once per side, keyed by side', () => {
    const view = corpKills(withMails([mail(7, 1, 'kill'), mail(7, 1, 'loss')]), at);
    expect(view.belowTables?.L?.rows.map((row) => row.key)).toEqual(['7:kill', '7:loss']);
  });

  it('draws no charts for a corporation with no killboard history', () => {
    expect(corpKills(feeds({ stats: null }), at).charts).toBeUndefined();
  });
});
