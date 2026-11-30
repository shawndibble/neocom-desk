import { describe, expect, it } from 'vitest';
import type { PayeeOwed } from '../../data/miningTaxPayees';
import type { BulletChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { miningTaxCharts } from './miningTaxCharts';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const payee = (name: string, unpaidIsk: number, oldestDays: number | null): PayeeOwed => ({
  payeeId: name,
  name,
  unpaidIsk,
  oldestDays,
  entries: 1,
});

const bulletAt = (charts: ReturnType<typeof miningTaxCharts>, size: WidgetSize) => {
  const chart = charts?.[size];
  if (chart?.kind !== 'bullet') throw new Error('expected a bullet chart');
  return chart as BulletChartModel;
};

describe('miningTaxCharts', () => {
  it('draws nothing when nothing is owed', () => {
    expect(miningTaxCharts(t, [])).toBeUndefined();
    expect(miningTaxCharts(t, [payee('Paid up', 0, null)])).toBeUndefined();
  });

  it('S is the largest debt, its age against the 30-day tick', () => {
    const s = bulletAt(
      miningTaxCharts(t, [payee('Small', 1_000_000, 40), payee('Big', 90_000_000, 5)]),
      'S'
    );
    expect(s.rows).toHaveLength(1);
    expect(s.rows[0]).toMatchObject({
      label: 'Big',
      value: 5,
      max: 60,
      target: 30,
      color: 'accent',
    });
    expect(s.rows[0]!.text).toBe('overview.widgets.chart.miningTax.row{"isk":"90M","count":5}');
    expect(s.summary).toContain('miningTax.largest');
  });

  it('M, L and Full draw a bullet per Payee, largest first, late ones in warning', () => {
    const charts = miningTaxCharts(t, [payee('Young', 2_000_000, 3), payee('Late', 5_000_000, 75)]);
    const m = bulletAt(charts, 'M');
    expect(m.rows.map((row) => [row.label, row.value, row.color])).toEqual([
      ['Late', 60, 'warning'],
      ['Young', 3, 'accent'],
    ]);
    expect(m.rows[0]!.text).toContain('"count":75');
    expect(bulletAt(charts, 'L')).toBe(m);
    expect(bulletAt(charts, 'F')).toBe(m);
    expect(m.summary).toContain('"late":1');
  });

  it('caps at six Payees and says the Table lists the rest', () => {
    const payees = Array.from({ length: 8 }, (_, i) => payee(`P${i}`, 1_000_000 * (i + 1), i));
    const m = bulletAt(miningTaxCharts(t, payees), 'M');
    expect(m.rows).toHaveLength(6);
    expect(m.note).toContain('miningTax.moreInTable{"shown":6,"count":8}');
  });

  it('one Payee is one bullet at every size, not a breakdown, and an undated debt shows only its ISK', () => {
    const charts = miningTaxCharts(t, [payee('', 4_000_000, null)]);
    const m = bulletAt(charts, 'M');
    expect(m.rows).toEqual([
      expect.objectContaining({
        label: 'overview.widgets.miningTax.noPayee',
        value: 0,
        text: '4M',
      }),
    ]);
    expect(m.note).not.toContain('moreInTable');
  });
});
