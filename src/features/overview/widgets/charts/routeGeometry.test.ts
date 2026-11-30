import { describe, expect, it } from 'vitest';
import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import {
  killFractions,
  pipCenterPx,
  pipLayout,
  routeChartLayout,
  routeLabels,
  ANGLED_FOOTPRINT_PX,
  ANGLED_MAX_PX,
  ANGLE_DEG,
  XS_OVER_LABEL,
} from './routeGeometry';
import type { RouteSystem } from './types';

const sys = (name: string, security: number | null, over: Partial<RouteSystem> = {}) => ({
  key: name,
  name,
  security,
  ...over,
});

const highsec = (count: number) => Array.from({ length: count }, (_, i) => sys(`Sys${i}`, 0.9));

describe('pipLayout', () => {
  it('spreads a short route across the width with a 2px gap', () => {
    expect(pipLayout(10, 300)).toEqual({ pitchPx: 30, gapPx: 2, continuous: false });
  });

  it('keeps a 40-jump route as separate pips at least 3px wide in a 220px card', () => {
    const layout = pipLayout(40, 196);
    expect(layout.continuous).toBe(false);
    expect(layout.gapPx).toBe(1);
    expect(layout.pitchPx - layout.gapPx).toBeGreaterThanOrEqual(3);
  });

  it('turns into a continuous segmented bar once pips would drop under 2px', () => {
    expect(pipLayout(100, 196)).toMatchObject({ continuous: true, gapPx: 0 });
  });

  it('handles an empty route and a zero width', () => {
    expect(pipLayout(0, 300).pitchPx).toBe(0);
    expect(pipLayout(5, 0).pitchPx).toBe(0);
  });

  it('centres each pip in its slot, net of the gap', () => {
    const layout = pipLayout(10, 300);
    expect(pipCenterPx(0, layout)).toBe(14);
    expect(pipCenterPx(9, layout)).toBe(284);
  });
});

describe('killFractions', () => {
  it('scales kills on one shared max and leaves unknown kills at zero', () => {
    expect(
      killFractions([
        sys('A', 0.4, { kills: 9 }),
        sys('B', 0.5, { kills: 3 }),
        sys('C', 0.9),
        sys('D', 0.9, { kills: 0 }),
      ])
    ).toEqual([1, 1 / 3, 0, 0]);
  });

  it('is all zero when no system has kills', () => {
    expect(killFractions([sys('A', 0.9), sys('B', 0.9, { kills: 0 })])).toEqual([0, 0]);
  });
});

describe('routeLabels', () => {
  const jitaAmarr = [
    sys('Jita', 0.9),
    sys('Perimeter', 1),
    sys('Urlen', 0.9),
    sys('Sirppala', 0.8),
    sys('Inaro', 0.9),
    sys('Kaaputenen', 0.8),
    sys('Niarja', 0.5, { flag: 'Gank chokepoint' }),
    sys('Madirmilire', 0.5),
    sys('Ashab', 0.6),
    sys('Amarr', 1),
  ];

  it('names only the two endpoints in ends mode, pinned to the edges', () => {
    const { orientation, labels } = routeLabels(jitaAmarr, 'ends', 300);
    expect(orientation).toBe('across');
    expect(labels.map((l) => l.index)).toEqual([0, 9]);
    expect(labels[0].leftPx).toBe(0);
    expect(labels[1].leftPx + labels[1].widthPx).toBe(300);
  });

  it('caps endpoint labels so the two never meet on a narrow card', () => {
    const route = [sys('Kassigainen', 0.8), sys('Madirmilire', 0.5)];
    const { labels } = routeLabels(route, 'ends', 120);
    expect(labels).toHaveLength(2);
    expect(labels[0].leftPx + labels[0].widthPx).toBeLessThan(labels[1].leftPx);
  });

  it('adds flagged and low or null systems in danger mode', () => {
    const route = [
      sys('Amarr', 1),
      sys('Ashab', 0.6),
      sys('Tama', 0.3, { flag: 'Gate camp' }),
      sys('Nourvukaiken', 0.8),
      sys('Kedama', 0.4),
      sys('Hakonen', 0.9),
      sys('Rancer', 0.4, { kills: 7 }),
      sys('Miroitem', 0.5),
      sys('Crielere', 0.9),
      sys('Jita', 0.9),
    ];
    const { labels } = routeLabels(route, 'danger', 900);
    expect(labels.map((l) => l.index).sort((a, b) => a - b)).toEqual([0, 2, 4, 6, 9]);
  });

  it('drops a danger label that would collide, keeping the flagged one', () => {
    const route = [
      sys('Amarr', 1),
      sys('Ashab', 0.6),
      sys('Kedama', 0.4),
      sys('Tama', 0.3, { flag: 'Gate camp' }),
      sys('Nourvukaiken', 0.8),
      sys('Jita', 0.9),
    ];
    const { labels } = routeLabels(route, 'danger', 240);
    const shown = labels.map((l) => l.index);
    expect(shown).toContain(3);
    expect(shown).not.toContain(2);
    const sorted = [...labels].sort((a, b) => a.leftPx - b.leftPx);
    sorted.slice(1).forEach((label, i) => {
      expect(label.leftPx).toBeGreaterThan(sorted[i].leftPx + sorted[i].widthPx);
    });
  });

  it('lays every name across in all mode when they fit', () => {
    const { orientation, labels } = routeLabels(jitaAmarr.slice(0, 4), 'all', 900);
    expect(orientation).toBe('across');
    expect(labels).toHaveLength(4);
  });

  it('angles names in all mode when they would collide across', () => {
    const { orientation, labels } = routeLabels(jitaAmarr, 'all', 300);
    expect(orientation).toBe('angled');
    expect(labels).toHaveLength(10);
  });

  it('thins angled names on a route too dense to name every system', () => {
    const route = highsec(60);
    const width = 400;
    const { orientation, labels } = routeLabels(route, 'all', width);
    expect(orientation).toBe('angled');
    expect(labels.length).toBeLessThan(60);
    expect(labels.length).toBeLessThanOrEqual(Math.floor(width / ANGLED_FOOTPRINT_PX) + 1);
    expect(labels.map((l) => l.index)).toEqual(expect.arrayContaining([0, 59]));
  });

  it('names a one-system route once', () => {
    expect(routeLabels([sys('Jita', 0.9)], 'ends', 200).labels).toHaveLength(1);
  });
});

describe('routeChartLayout', () => {
  const across = [sys('Jita', 0.9), sys('Amarr', 1)];

  it('keeps the full width and one line of height when names fit across', () => {
    expect(routeChartLayout({ systems: across, labels: 'all' }, 300)).toMatchObject({
      orientation: 'across',
      widthPx: 300,
      reservePx: 0,
      heightPx: 16,
    });
  });

  it('reserves room on the right for the last angled name and drops by its reach', () => {
    const route = Array.from({ length: 30 }, (_, i) => sys(`System ${i}`, 0.5));
    const layout = routeChartLayout({ systems: route, labels: 'all' }, 300);
    const angle = (ANGLE_DEG * Math.PI) / 180;
    expect(layout.orientation).toBe('angled');
    expect(layout.reservePx).toBeGreaterThan(0);
    expect(layout.widthPx).toBeCloseTo(300 - layout.reservePx);
    const reach = layout.reservePx / Math.cos(angle);
    expect(layout.heightPx).toBeCloseTo(reach * Math.sin(angle) + 18);
    expect(layout.labels.every((l) => l.leftPx + l.widthPx <= layout.widthPx)).toBe(true);
  });

  it('caps the reach of a very long name', () => {
    const route = Array.from({ length: 30 }, (_, i) =>
      sys(`A very long system name number ${i}`, 0.5)
    );
    const layout = routeChartLayout({ systems: route, labels: 'all' }, 300);
    expect(layout.reservePx).toBeCloseTo(ANGLED_MAX_PX * Math.cos((ANGLE_DEG * Math.PI) / 180));
  });

  it('measures names across at the 12px label size the chart draws them in', () => {
    const layout = routeChartLayout({ systems: across, labels: 'ends' }, 300);
    expect(layout.labels[0]!.widthPx).toBeCloseTo(chartLabelWidthPx('Jita') * XS_OVER_LABEL);
  });
});
