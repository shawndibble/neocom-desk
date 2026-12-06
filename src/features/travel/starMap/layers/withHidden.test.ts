import { describe, expect, it } from 'vitest';
import type { MapSystem } from '@/engine/starMap/model';
import { FAINT_DOT } from './plain';
import { defineLayer, type LayerData } from './types';
import { withHidden } from './withHidden';

const layer = defineLayer<string>({
  id: 'owner',
  order: 0,
  labelKey: 'x',
  load: () => Promise.resolve({ values: new Map(), fetchedAt: null }),
  dot: (_s, v) => ({ fill: v ? `#${v}` : null, r: 3 }),
  figure: (_s, v) => (v ? { text: v } : null),
  regionTint: (data, systems) =>
    new Map(
      systems.flatMap((s) => {
        const v = data.values.get(s.id);
        return v ? [[s.regionId, `#${v}`] as const] : [];
      })
    ),
  legendKey: (v) => v ?? 'none',
  legend: () => [],
});

const a = { id: 1, regionId: 10 } as MapSystem;
const b = { id: 2, regionId: 20 } as MapSystem;
const data: LayerData<unknown> = {
  values: new Map([
    [1, 'aaa'],
    [2, 'bbb'],
  ]),
  fetchedAt: null,
  status: 'ready',
};

describe('withHidden', () => {
  it('returns the layer itself when nothing is hidden', () => {
    expect(withHidden(layer, new Set())).toBe(layer);
  });

  it('drops a hidden category to the faint dot, with no figure and no region tint', () => {
    const shown = withHidden(layer, new Set(['aaa']));
    expect(shown.id).toBe('owner');
    expect(shown.dot(a, 'aaa')).toEqual({ fill: FAINT_DOT, r: 2 });
    expect(shown.dot(b, 'bbb')).toEqual({ fill: '#bbb', r: 3 });
    expect(shown.figure?.(a, 'aaa')).toBeNull();
    expect(shown.figure?.(b, 'bbb')).toEqual({ text: 'bbb' });
    expect(shown.regionTint?.(data, [a, b])).toEqual(new Map([[20, '#bbb']]));
  });

  it('hides systems with no value under their own key', () => {
    expect(withHidden(layer, new Set(['none'])).dot(a, undefined)).toEqual({
      fill: FAINT_DOT,
      r: 2,
    });
  });
});
