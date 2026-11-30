import { beforeAll, describe, expect, it } from 'vitest';
import { DAY_MS } from '@/lib/age';
import { feedsOf, kindSumsAcrossCharacters, allKindIds, ensureBuilders } from './models';
import { buildView } from './models';
import type { BuildContext, FeedState } from './types';
import type { WalletAllData } from './kindLoaders';

beforeAll(() => ensureBuilders(allKindIds()));

const NOW = Date.parse('2026-10-11T12:00:00Z');
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;
const ctx = (patch: Partial<BuildContext> = {}): BuildContext => ({
  t,
  now: NOW,
  activeCharacterId: 1,
  scopeAll: true,
  notTrainingAlert: false,
  range: 30,
  ...patch,
});
const ok = <T>(data: T): FeedState<T> => ({ data, error: false, loading: false });
const character = (id: number, balance: number | null, needsReauth = false) => ({
  characterId: id,
  name: `Pilot ${id}`,
  balance,
  needsReauth,
  fetchedAt: balance === null ? null : NOW - id,
  fromCache: false,
});

describe('Wallet across every Character', () => {
  it('sums across Characters and reads its own feeds when scoped to All', () => {
    expect(kindSumsAcrossCharacters('wallet')).toBe(true);
    expect(feedsOf('wallet', undefined, true)).toEqual(['walletAll', 'journalAll']);
    expect(feedsOf('wallet')).toEqual(['wallet', 'journal']);
    expect(feedsOf('wallet', { show: 'balance' }, true)).toEqual(['walletAll', 'journalAll']);
    expect(feedsOf('wallet', { show: 'flow' }, true)).toEqual(['journalAll']);
  });

  it('adds the balances, largest first, and counts the Characters it could not read', () => {
    const data: WalletAllData = {
      characters: [character(1, 100), character(2, 300), character(3, null, true)],
      skippedCount: 1,
    };
    const view = buildView('wallet', { walletAll: ok(data) }, ctx());
    expect(view.number.iskAmount).toBe(400);
    expect(view.rows.map((r) => r.title)).toEqual(['Pilot 2', 'Pilot 1']);
    expect(view.number.notes).toEqual(['overview.widgets.wallet.across.missing{"count":2}']);
    expect(view.table?.rows).toHaveLength(2);
    expect(view.fetchedAt).toEqual(new Date(NOW - 2));
  });

  it('asks for permission when no Character could be read and one lapsed', () => {
    const data: WalletAllData = { characters: [character(1, null, true)], skippedCount: 0 };
    const view = buildView('wallet', { walletAll: ok(data) }, ctx());
    expect(view.status.needsPermission).toBe(true);
  });

  it("keeps the header Character's read when the widget is not on All", () => {
    const view = buildView(
      'wallet',
      {
        wallet: ok({
          result: { data: 50, fetchedAt: new Date(NOW), fromCache: false, truncated: false },
          needsReauth: false,
        }),
      },
      ctx({ scopeAll: false })
    );
    expect(view.number.iskAmount).toBe(50);
  });

  it('draws Flow from the merged journal when on All', () => {
    const entry = (id: number, amount: number) => ({
      id,
      amount,
      balance: 0,
      date: '2026-10-10T00:00:00Z',
      ref_type: 'bounty_prize',
    });
    const journalAll = ok({
      result: {
        data: [entry(1, 100), entry(2, 50)],
        fetchedAt: new Date(NOW),
        fromCache: false,
        truncated: false,
      },
      needsReauth: false,
    });
    const view = buildView('wallet', { journalAll } as never, ctx({ show: 'flow' }));
    expect(view.number.iskAmount).toBe(150);
  });

  const journalEntry = (id: number, ago: number, amount: number, refType = 'bounty_prizes') => ({
    id,
    amount,
    balance: 0,
    date: new Date(NOW - ago).toISOString(),
    ref_type: refType,
    description: '',
  });
  const journalAll = (entries: ReturnType<typeof journalEntry>[]) =>
    ok({
      result: { data: entries, fetchedAt: new Date(NOW), fromCache: false, truncated: false },
      needsReauth: false,
    });

  it('with one Character, falls back to that Character alone: no one-bar breakdown', () => {
    const data: WalletAllData = { characters: [character(1, 500)], skippedCount: 0 };
    const journal = journalAll([
      { ...journalEntry(1, 3 * DAY_MS, 100), balance: 400 },
      { ...journalEntry(2, DAY_MS, 100), balance: 500 },
    ]);
    const view = buildView('wallet', { walletAll: ok(data), journalAll: journal }, ctx());
    expect(view.number.iskAmount).toBe(500);
    expect(view.number.notes).toBeUndefined();
    expect(view.chart?.kind).toBe('area');
    expect(view.rows).toEqual([]);
    expect(view.table?.columns.map((c) => c.key)).toEqual(['type', 'amount', 'when', 'balance']);
    expect(view.charts?.M?.kind).toBe('bars');
    const large = view.charts?.L;
    if (large?.kind !== 'waterfall') throw new Error('waterfall');
    expect(large.start?.value).toBe(300);
    expect(large.end.value).toBe(500);
    expect(view.tables?.L?.rows.map((r) => r.key)).toEqual(['start', 'bounties', 'now']);
  });

  it('builds the one Character view from the Character the feed read, not a made-up balance', () => {
    const data: WalletAllData = { characters: [character(1, null, true)], skippedCount: 0 };
    const view = buildView('wallet', { walletAll: ok(data) }, ctx());
    expect(view.number.iskAmount).toBeUndefined();
    expect(view.fetchedAt).toBeNull();
    expect(view.number.notes).toEqual(['overview.widgets.wallet.across.missing{"count":1}']);
  });

  it('keeps the across view when a skipped Character may be in the merged journal', () => {
    const data: WalletAllData = { characters: [character(1, 500)], skippedCount: 1 };
    const journal = journalAll([
      journalEntry(1, DAY_MS, 100),
      journalEntry(2, DAY_MS, 900, 'player_donation'),
    ]);
    const view = buildView('wallet', { walletAll: ok(data), journalAll: journal }, ctx());
    expect(view.number.secondary?.text).toBe(
      'overview.widgets.wallet.across.characters{"count":1}'
    );
    expect(view.number.notes).toEqual(['overview.widgets.wallet.across.missing{"count":1}']);
    expect(view.table?.columns.map((c) => c.key)).toEqual(['character', 'balance', 'share']);
    expect(view.chart).toBeUndefined();
  });

  it('with only one Character holding ISK, draws no one-entry breakdown but the merged flow', () => {
    const data: WalletAllData = {
      characters: [character(1, 500), character(2, null, true)],
      skippedCount: 0,
    };
    const journal = journalAll([journalEntry(1, DAY_MS, 150)]);
    const view = buildView('wallet', { walletAll: ok(data), journalAll: journal }, ctx());
    expect(view.number.notes).toEqual(['overview.widgets.wallet.across.missing{"count":1}']);
    expect(view.chart).toBeUndefined();
    expect(view.charts?.M?.kind).toBe('bars');
    expect(view.charts?.L?.kind).toBe('waterfall');
  });

  it('lists the waterfall groups as the Table at L and Full, the newest journal rows below', () => {
    const data: WalletAllData = { characters: [character(1, 500)], skippedCount: 0 };
    const journal = journalAll([
      journalEntry(1, DAY_MS, 150),
      journalEntry(2, DAY_MS, 50, 'bounty_prize'),
      journalEntry(3, DAY_MS, -40, 'brokers_fee'),
    ]);
    const view = buildView('wallet', { walletAll: ok(data), journalAll: journal }, ctx());
    expect(view.table?.columns[0]?.key).toBe('type');
    const large = view.tables?.L;
    expect(view.tables?.F).toBe(large);
    expect(large?.columns.map((c) => c.key)).toEqual([
      'group',
      'net',
      'income',
      'spending',
      'share',
    ]);
    expect(large?.rows.map((r) => [r.key, r.cells[0]])).toEqual([
      ['bounties', 'overview.widgets.wallet.chart.group.bounties'],
      ['fees', 'overview.widgets.wallet.chart.group.fees'],
    ]);
    const waterfall = view.charts?.L;
    if (waterfall?.kind !== 'waterfall') throw new Error('waterfall');
    expect(waterfall.steps.map((step) => step.key)).toEqual(['bounties.in', 'fees.out']);
  });

  it('with several Characters, keeps the per-Character bars and bridges the combined net at L', () => {
    const data: WalletAllData = {
      characters: [character(1, 100), character(2, 300)],
      skippedCount: 0,
    };
    const journal = journalAll([
      journalEntry(1, DAY_MS, 150),
      journalEntry(2, DAY_MS, -50, 'brokers_fee'),
    ]);
    const view = buildView('wallet', { walletAll: ok(data), journalAll: journal }, ctx());
    expect(view.chart?.kind).toBe('hbars');
    const large = view.charts?.L;
    if (large?.kind !== 'waterfall') throw new Error('waterfall');
    expect(large.start).toBeUndefined();
    expect(large.end.value).toBe(100);
    expect(view.tables?.L?.rows.map((r) => r.key)).toEqual(['bounties', 'fees']);
    expect(view.charts?.F?.kind).toBe('waterfall');
    expect(view.charts?.M).toBeUndefined();
    expect(view.table?.columns[0]?.key).toBe('character');
    expect(view.tables?.L?.columns[0]?.key).toBe('group');
  });
});
