import { beforeAll, describe, expect, it } from 'vitest';
import type { WalletJournalEntry } from '@/esi/endpoints';
import { resolveWidget } from '../state';
import { shownPick, visibleColumns } from '../tableModel';
import { sortTableRows } from '../tableSortPage';
import { allKindIds, buildView, ensureBuilders, feedsOf } from './models';
import type { RattingWidgetData } from './rattingLoader';
import type { BuildContext, FeedState } from './types';

beforeAll(() => ensureBuilders(allKindIds()));

const NOW = Date.parse('2026-12-07T12:00:00Z');
const MIN = 60_000;
const DAY = 86_400_000;

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const ctx = (patch: Partial<BuildContext> = {}): BuildContext => ({
  t,
  now: NOW,
  activeCharacterId: 91,
  scopeAll: false,
  notTrainingAlert: false,
  range: 7,
  ...patch,
});

let nextId = 1;
const tick = (
  at: number,
  amount: number,
  system: number,
  extra: Partial<WalletJournalEntry> = {}
): WalletJournalEntry => ({
  id: nextId++,
  date: new Date(at).toISOString(),
  ref_type: 'bounty_prizes',
  description: '',
  amount,
  tax: 0,
  context_id: system,
  context_id_type: 'system_id',
  reason: '1: 3',
  ...extra,
});

const run = (from: number, count: number, amount: number, system: number) =>
  Array.from({ length: count }, (_, i) => tick(from + i * 20 * MIN, amount, system));

const EFA = 30002537;
const TAMA = 30002813;
const KEDAMA = 30002638;

const journal: WalletJournalEntry[] = [
  ...run(NOW - 3 * DAY, 9, 12_000_000, EFA),
  ...run(NOW - 2 * DAY, 6, 10_000_000, TAMA),
  ...run(NOW - 1 * DAY, 4, 9_800_000, KEDAMA),
  tick(NOW - DAY / 2, 5_000_000, EFA, { ref_type: 'ess_escrow_transfer', context_id: undefined }),
  tick(NOW - 7 * DAY, 100, 0, { ref_type: 'market_transaction', context_id: undefined }),
];

const data = (
  entries: readonly WalletJournalEntry[] = journal,
  patch: Partial<RattingWidgetData> = {}
): RattingWidgetData => ({
  journals: [{ characterId: 91, entries: [...entries] }],
  needsReauth: false,
  fetchedAt: new Date(NOW),
  fromCache: false,
  factions: new Map([[1, 'Guristas']]),
  systems: new Map([
    [EFA, 'Efa'],
    [TAMA, 'Tama'],
    [KEDAMA, 'Kedama'],
  ]),
  ...patch,
});

const ok = <T>(value: T): FeedState<T> => ({ data: value, error: false, loading: false });
const view = (value: RattingWidgetData, patch: Partial<BuildContext> = {}) =>
  buildView('ratting', { ratting: ok(value) }, ctx(patch));

describe('ratting kind', () => {
  it('reads the ratting feed, or the account-wide one', () => {
    expect(feedsOf('ratting')).toEqual(['ratting']);
  });

  it('builds the Number from sessions: ISK per hour, sessions, hours, best system', () => {
    const { number } = view(data());
    expect(number.unit).toBe('overview.widgets.ratting.unit');
    expect(number.secondary?.text).toBe(
      'overview.widgets.ratting.stats{"count":3,"hours":"6.3","days":7}'
    );
    expect(number.notes?.[0]).toContain('"name":"Efa"');
    expect(number.iskAmount).toBeGreaterThan(30_000_000);
  });

  it('rates each system by ISK per hour in the Table, best first, with detail and Place', () => {
    const { table } = view(data());
    expect(table?.rows.map((row) => row.key)).toEqual([String(EFA), String(TAMA), String(KEDAMA)]);
    const efa = table!.rows[0]!;
    expect(efa.cells[0]).toBe('Efa');
    expect(efa.cells[5]).toBe('Guristas');
    expect(efa.cells[6]).toBe('—');
    expect(efa.detail?.place).toEqual({ systemId: EFA, name: 'Efa' });
  });

  it('declares priority and sortable on every column, in the ticket order', () => {
    const columns = view(data()).table!.columns;
    expect(columns.map((c) => c.key)).toEqual([
      'system',
      'sessions',
      'hours',
      'isk',
      'iskPerHour',
      'faction',
      'tax',
    ]);
    for (const column of columns) {
      expect(column.priority, column.key).toBeTypeOf('number');
      expect(column.sortable, column.key).toBe(true);
    }
    expect([...columns].sort((a, b) => a.priority! - b.priority!).map((c) => c.key)).toEqual([
      'system',
      'iskPerHour',
      'hours',
      'isk',
      'sessions',
      'faction',
      'tax',
    ]);
  });

  it('fits 2, 4, 6 and all columns at S, M, L and Full, and the picker offers all seven', () => {
    const columns = view(data()).table!.columns;
    const keys = (size: 'S' | 'M' | 'L' | 'F') => visibleColumns(columns, size).map((c) => c.key);
    expect(keys('S')).toEqual(['system', 'iskPerHour']);
    expect(keys('M')).toEqual(['system', 'hours', 'isk', 'iskPerHour']);
    expect(keys('L')).toHaveLength(6);
    expect(keys('F')).toHaveLength(7);
    expect(shownPick(columns, 'F')).toHaveLength(6);
  });

  it('sorts ISK per hour as numbers, not text', () => {
    const rows = view(data()).table!.rows;
    const iskPerHour = 4;
    const ascending = sortTableRows(rows, iskPerHour, 'asc').map((row) => row.cells[0]);
    expect(ascending).toEqual(['Kedama', 'Tama', 'Efa']);
    const small = [
      { key: 'a', cells: ['a'], sort: [undefined, undefined, undefined, undefined, 9_800_000] },
      { key: 'b', cells: ['b'], sort: [undefined, undefined, undefined, undefined, 12_000_000] },
    ];
    expect(sortTableRows(small, iskPerHour, 'asc').map((r) => r.key)).toEqual(['a', 'b']);
  });

  it('shows corp tax as a figure when any was paid', () => {
    const taxed = journal.map((e) => (e.context_id === TAMA ? { ...e, tax: 1_000_000 } : e));
    const tama = view(data(taxed)).table!.rows.find((row) => row.key === String(TAMA))!;
    expect(tama.cells[6]).toMatchObject({ iskAmount: 6_000_000 });
  });

  it('draws a chart per size: latest sessions at S, more at L, per-day bars at Full', () => {
    const { charts } = view(data(), { range: 7 });
    expect(Object.keys(charts ?? {}).sort()).toEqual(['F', 'L', 'M', 'S']);
    const bars = (size: 'S' | 'M' | 'L' | 'F') => {
      const chart = charts![size]!;
      if (chart.kind !== 'bars') throw new Error('not bars');
      return chart;
    };
    expect(bars('S').values).toHaveLength(3);
    expect(bars('S').barLabels).toBeUndefined();
    expect(bars('M').barLabels).toHaveLength(3);
    expect(bars('L').xStart).toBeDefined();
    expect(bars('F').values).toHaveLength(7);
    expect(bars('F').tips?.[6]?.rows).toHaveLength(1);
    expect(bars('S').tips?.[0]?.rows.map((r) => r.label)).toContain(
      'widgetCharts.ratting.tip.faction'
    );
  });

  it('puts the table beside the chart at L and Full, all columns below at Full', () => {
    const v = view(data());
    expect(v.besideTables?.L?.columns.map((c) => c.key)).not.toContain('faction');
    expect(v.belowTables?.F?.columns).toHaveLength(7);
  });

  it('says how far the journal reaches when the range asks for more', () => {
    const { number } = view(data(), { range: 30 });
    expect(number.notes?.some((n) => n.includes('ratting.partial'))).toBe(true);
    expect(view(data(), { range: 7 }).number.notes?.some((n) => n.includes('partial'))).toBe(false);
  });

  it('repeats the coverage note on the chart and the table', () => {
    const v = view(data(), { range: 30 });
    expect(v.table?.footer).toContain('ratting.partial');
    const chart = v.charts!.M!;
    expect(chart.note).toContain('ratting.partial');
  });

  it('leaves ticks outside the range out', () => {
    const { number } = view(data(), { range: 7 });
    const old = [...journal, ...run(NOW - 20 * DAY, 9, 50_000_000, EFA)];
    expect(view(data(old), { range: 7 }).number.value).toBe(number.value);
  });

  it('is empty with no bounties, and asks for the grant when the scope is missing', () => {
    const none = view(data([journal[journal.length - 1]!]));
    expect(resolveWidget(none.status).state).toBe('empty');
    expect(none.emptyMessage).toContain('emptyRange');
    const denied = view(data([], { needsReauth: true }));
    expect(resolveWidget(denied.status).state).toBe('needsPermission');
  });

  it('shows ESS-only totals with no rate and no rows', () => {
    const only = view(data([journal[journal.length - 2]!]));
    expect(resolveWidget(only.status).state).not.toBe('empty');
    expect(only.number.value).toBe('—');
    expect(only.number.secondary?.text).toContain('essOnly');
    expect(only.table?.rows).toEqual([]);
    expect(only.charts).toEqual({});
  });

  it('does not merge two Characters who rat at the same time', () => {
    const two: RattingWidgetData = {
      ...data(),
      journals: [
        { characterId: 91, entries: run(NOW - DAY, 3, 1_000_000, EFA) },
        { characterId: 92, entries: run(NOW - DAY + 5 * MIN, 3, 1_000_000, EFA) },
      ],
    };
    const v = buildView('ratting', { rattingAll: ok(two) }, ctx({ scopeAll: true }));
    expect(v.number.secondary?.text).toContain('"count":2');
  });
});
