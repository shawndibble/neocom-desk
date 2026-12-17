import { describe, expect, it } from 'vitest';
import type { SpendingRowWithPrevious } from '@/engine/corp/spendingBySource';
import { corpSpending } from './corpSpendingModels';
import type { BuildContext, Feeds } from './types';

const t = (key: string, options?: Record<string, unknown>) => {
  const rest = { ...options };
  return Object.keys(rest).length ? `${key}${JSON.stringify(rest)}` : key;
};
const ctx = { t, now: 0, activeCharacterId: 1, scopeAll: false, range: 30 } as BuildContext;

const KINDS = ['fuel', 'srp', 'rent', 'fees', 'ships', 'modules', 'contracts', 'donations'];

function feedOf(count: number, withPrevious: boolean): Feeds {
  const amounts = KINDS.slice(0, count).map((_, i) => (count - i) * 100);
  const total = amounts.reduce((a, b) => a + b, 0);
  const rows: SpendingRowWithPrevious[] = KINDS.slice(0, count).map((kind, i) => ({
    kind,
    amount: amounts[i]!,
    share: amounts[i]! / total,
    previous: withPrevious ? amounts[i]! / 2 : null,
  }));
  return {
    corpSpending: {
      loading: false,
      error: false,
      data: {
        readable: true,
        needsReauth: false,
        fetchedAt: new Date(0),
        fromCache: false,
        rows,
      },
    },
  } as Feeds;
}

describe('corpSpending widget', () => {
  it('draws a stacked bar with three named sources at S, no overflow line', () => {
    const view = corpSpending(feedOf(8, false), ctx);
    const s = view.charts!.S!;
    expect(s.kind).toBe('stack');
    if (s.kind !== 'stack') return;
    expect(s.parts.filter((p) => !p.unlabelled)).toHaveLength(3);
    expect(s.parts.at(-1)?.unlabelled).toBe(true);
  });

  it('draws bar rows at M with the change on each row, folding the tail into one row', () => {
    const view = corpSpending(feedOf(8, true), ctx);
    const m = view.charts!.M!;
    expect(m.kind).toBe('hbars');
    if (m.kind !== 'hbars') return;
    expect(m.rows).toHaveLength(6);
    expect(m.rows.at(-1)?.key).toBe('other');
    expect(m.rows.every((row) => row.cells?.length === 1)).toBe(true);
  });

  it('draws a donut at L and F with the full table beside it', () => {
    const view = corpSpending(feedOf(8, true), ctx);
    for (const size of ['L', 'F'] as const) {
      expect(view.charts![size]!.kind).toBe('donut');
      expect(view.besideTables![size]!.rows).toHaveLength(8);
      expect(view.besideTables![size]!.columns.map((c) => c.key)).toEqual([
        'source',
        'amount',
        'share',
        'change',
      ]);
    }
  });

  it('gives every donut part a colour at the fold boundary', () => {
    for (const count of [5, 6, 7]) {
      const donut = corpSpending(feedOf(count, false), ctx).charts!.L!;
      if (donut.kind !== 'donut') throw new Error('donut expected');
      expect(donut.parts.every((part) => part.color !== undefined)).toBe(true);
      expect(donut.parts.length).toBeLessThanOrEqual(5);
    }
  });

  it('lists every source at F, with no overflow button', () => {
    const view = corpSpending(feedOf(8, true), ctx);
    expect(view.besideTables!.F!.showAll).toBe(true);
    expect(view.besideTables!.L!.showAll).toBeUndefined();
  });

  it('leaves the change off the rows and the table when no archive covers it', () => {
    const view = corpSpending(feedOf(3, false), ctx);
    const m = view.charts!.M!;
    if (m.kind !== 'hbars') throw new Error('hbars expected');
    expect(m.rows.every((row) => row.cells === undefined)).toBe(true);
    expect(view.table!.columns.map((c) => c.key)).toEqual(['source', 'amount', 'share']);
    expect(view.besideTables!.F!.columns).toHaveLength(3);
  });

  it('draws no chart without spending', () => {
    const view = corpSpending(feedOf(0, false), ctx);
    expect(view.chart).toBeUndefined();
    expect(view.charts).toBeUndefined();
  });
});
