import { describe, expect, it } from 'vitest';
import { formatTimestamp } from '@/lib/timestamp';
import type { NetWorthCharacter } from './kindLoaders';
import { assetsByStation } from './netWorthCharts';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const JITA = 60003760;

function character(extra: Partial<NetWorthCharacter> = {}): NetWorthCharacter {
  return {
    characterId: 91,
    day: '2026-11-28',
    covered: true,
    layers: { isk: 0, assets: 100, escrow: 0, sellOrders: 0, contracts: 0 },
    history: [],
    locations: [{ id: JITA, kind: 'station', value: 100, name: null }],
    ...extra,
  };
}

describe('assetsByStation', () => {
  it('names an unnamed station by its id and says the history is at Large', () => {
    const stations = assetsByStation(t, [character()], 'As of day');
    expect(stations?.treemap.items[0]?.label).toBe(`assets.stationLabel{"id":${JITA}}`);
    expect(stations?.treemap.note).toBe(
      'overview.widgets.netWorth.chart.byStation As of day overview.widgets.netWorth.chart.historyAtLarge'
    );
    expect(stations?.table.footer).toBeUndefined();
  });

  it('dates a split recorded on this device at another time than the snapshot', () => {
    const at = Date.UTC(2026, 10, 28, 9);
    const later = character({ characterId: 92, locationsAt: at + 3_600_000 });
    const stations = assetsByStation(t, [character({ locationsAt: at }), later], 'As of day');
    const asOf = `overview.widgets.netWorth.chart.locationsAsOf{"time":"${formatTimestamp(new Date(at))}"}`;
    expect(stations?.treemap.note).toBe(
      `overview.widgets.netWorth.chart.byStation ${asOf} overview.widgets.netWorth.chart.historyAtLarge`
    );
    expect(stations?.table.footer).toBe(asOf);
  });
});
