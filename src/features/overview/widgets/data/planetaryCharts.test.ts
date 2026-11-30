import { describe, expect, it } from 'vitest';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { planetaryCharts, type PlanetaryChartColony } from './planetaryCharts';

const NOW = Date.UTC(2026, 10, 29, 12);
const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}${JSON.stringify(options)}` : key;

const colony = (
  key: string,
  endHours: number,
  kind: PlanetaryChartColony['kind'] = 'running'
): PlanetaryChartColony => ({
  key,
  name: `Colony ${key}`,
  kind,
  state: `state:${kind}`,
  programs: [{ startMs: NOW - DAY_MS, endMs: NOW + endHours * HOUR_MS }],
});

const charts = (colonies: PlanetaryChartColony[]) =>
  planetaryCharts({ t, now: NOW, zone: 'UTC', colonies })!;

describe('planetaryCharts', () => {
  it('centres the ring on the largest unit of time left', () => {
    expect(charts([colony('a', 30)]).S).toMatchObject({ kind: 'ring', centre: '1d' });
    expect(charts([colony('a', 5)]).S).toMatchObject({ kind: 'ring', centre: '5h' });
  });

  it('draws a running colony whose programs all ended since load as stopped, not no chart', () => {
    const medium = charts([colony('a', -1), colony('b', 10)]).M;
    if (medium?.kind !== 'bullet') throw new Error('bullet');
    expect(medium.rows[0]).toMatchObject({
      label: 'Colony a',
      value: 0,
      color: 'warning',
      text: 'overview.widgets.planetary.state.stopped',
    });
    expect(medium.rows[1]).toMatchObject({ label: 'Colony b', color: 'warning' });
  });

  it('shows six colony bullets and says the Table lists the rest', () => {
    const many = Array.from({ length: 9 }, (_, i) => colony(String(i), 20 + i));
    const medium = charts(many).M;
    if (medium?.kind !== 'bullet') throw new Error('bullet');
    expect(medium.rows).toHaveLength(6);
    expect(medium.note).toContain(
      'overview.widgets.chart.planetary.bullet.moreInTable{"shown":6,"count":9}'
    );
  });

  it('draws a lane per colony through the shared lanes, a stopped one in warning with its state', () => {
    const large = charts([colony('a', 20), colony('b', -30, 'expired'), colony('c', 100)]).L;
    if (large?.kind !== 'timeline') throw new Error('timeline');
    expect(large.lanes.map((lane) => [lane.label, lane.color, lane.detail])).toEqual([
      ['Colony a', 'planetExtraction', undefined],
      ['Colony b', 'warning', 'state:expired'],
      ['Colony c', 'planetExtraction', undefined],
    ]);
    expect(large.summary).toBe(
      'overview.widgets.chart.planetary.lanes.summary{"count":1,"colonies":3,"days":3}'
    );
  });

  it('caps the lanes and names the colonies left out', () => {
    const many = Array.from({ length: 9 }, (_, i) => colony(String(i), 20 + i));
    const large = charts(many).L;
    if (large?.kind !== 'timeline') throw new Error('timeline');
    expect(large.lanes).toHaveLength(7);
    expect(large.moreLanes).toBe('overview.widgets.chart.planetary.lanes.moreColonies{"count":2}');
  });

  it('keeps the Full lanes for a board with no storage read', () => {
    expect(charts([colony('a', 20)]).F?.kind).toBe('timeline');
  });

  it('draws Full as a panel per colony: extractor time left on one shared scale and storage fill', () => {
    const full = charts([
      { ...colony('a', 12), storage: { usedM3: 9_500, capacityM3: 10_000 } },
      { ...colony('b', 60), storage: { usedM3: 2_000, capacityM3: 10_000 } },
      { ...colony('c', -30, 'expired'), storage: { usedM3: 0, capacityM3: 0 } },
      colony('d', 0, 'idle'),
    ]).F;
    if (full?.kind !== 'multiples') throw new Error('multiples');
    const [a, b, c, d] = full.panels;
    expect(a.title).toBe('Colony a');
    expect(a.rows[0]).toMatchObject({ value: 12 * HOUR_MS, max: 3 * DAY_MS });
    expect(b.rows[0]).toMatchObject({ value: 60 * HOUR_MS, max: 3 * DAY_MS });
    expect(a.rows[1]).toMatchObject({
      value: 0.95,
      max: 1,
      target: 0.9,
      color: 'warning',
      text: 'overview.widgets.planetary.storage.percent{"percent":95}',
    });
    expect(b.rows[1]).toMatchObject({ value: 0.2, color: 'neutral' });
    expect(c.rows[0]).toMatchObject({
      value: 0,
      color: 'warning',
      text: 'overview.widgets.planetary.state.stopped',
    });
    expect(c.rows[1].text).toBe('overview.widgets.planetary.storage.none');
    expect(c.rows[1].target).toBeUndefined();
    expect(d.rows[0]).toMatchObject({ value: 0, color: 'neutral', text: 'state:idle' });
    expect(d.rows[1].text).toBe('—');
    expect(full.note).toContain('multiples.note{"count":3,"target":90}');
  });

  it('caps Full at twelve panels and says the Table lists the rest', () => {
    const many = Array.from({ length: 14 }, (_, i) => ({
      ...colony(String(i), 20),
      storage: { usedM3: 1, capacityM3: 10 },
    }));
    const full = charts(many).F;
    if (full?.kind !== 'multiples') throw new Error('multiples');
    expect(full.panels).toHaveLength(12);
    expect(full.note).toContain('bullet.moreInTable{"shown":12,"count":14}');
    expect(full.summary).toContain('"count":14');
  });
});
