import { describe, expect, it } from 'vitest';
import { shiftUtcDate, utcDay } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { killsCharts } from './killsCharts';
import type { KillsEntry } from './kindLoaders';

const NOW = Date.UTC(2026, 10, 29, 12);
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const daysBack = (range: number) =>
  Array.from({ length: range }, (_, i) => shiftUtcDate(utcDay(NOW), i - range + 1));

const entry = (id: number, side: KillsEntry['side'], agoMs: number): KillsEntry => ({
  characterId: 1,
  killmailId: id,
  side,
  timeMs: NOW - agoMs,
  systemId: null,
  shipTypeId: null,
  flownTypeId: null,
  value: 1_000_000,
});

const entries = [
  entry(1, 'kill', HOUR_MS),
  entry(2, 'loss', 3 * DAY_MS),
  entry(3, 'kill', 20 * DAY_MS),
];

const charts = (patch: Partial<Parameters<typeof killsCharts>[0]> = {}) =>
  killsCharts({
    t,
    range: 30,
    days: daysBack(30),
    entries,
    listedRows: { L: 25, F: 25 },
    ...patch,
  })!;

describe('killsCharts', () => {
  it('carries the partial-data note into Medium, Large and Full', () => {
    const all = charts({ partial: 'PARTIAL' });
    for (const size of ['M', 'L', 'F'] as const) {
      expect(all[size]?.note).toContain('PARTIAL');
      expect(all[size]?.summary).toContain('PARTIAL');
    }
  });

  it('labels a short oldest week rather than letting it read as quiet', () => {
    const medium = charts().M;
    if (medium?.kind !== 'bars') throw new Error('bars');
    expect(medium.values).toHaveLength(10);
    expect(medium.tips![0]!.title).toContain('overview.widgets.chart.kills.signed.daysFrom');
    expect(medium.tips![0]!.title).toContain('"count":2');
    expect(medium.tips![2]!.title).toContain('overview.widgets.chart.kills.signed.weekOf');
    expect(medium.note).toContain('overview.widgets.chart.kills.signed.shortFirst{"count":2}');
  });

  it('adds no short-week note when the range splits into whole weeks', () => {
    const medium = charts({ range: 28, days: daysBack(28) }).M;
    expect(medium?.note).not.toContain('shortFirst');
  });

  it('draws counts and efficiency in the accent colour, not the signed-ISK one', () => {
    const all = charts();
    expect(all.S).toMatchObject({ kind: 'ring', color: 'accent' });
    expect(all.L).toMatchObject({ kind: 'punchcard', color: 'accent' });
  });

  it('says the punchcard counts every kill when the Table holds fewer', () => {
    const card = charts({ listedRows: { L: 2, F: 2 } }).L;
    expect(card?.note).toContain(
      'overview.widgets.chart.kills.punchcard.counted{"count":2,"rows":2}'
    );
    expect(card?.summary).toContain('punchcard.counted');
    expect(charts().L?.note).not.toContain('counted');
  });

  it('drops the counted note from a size whose chart lists no killmails', () => {
    const all = charts({ listedRows: { L: 2, F: null } });
    expect(all.L?.note).toContain('punchcard.counted');
    expect(all.F?.note).not.toContain('counted');
  });
});
