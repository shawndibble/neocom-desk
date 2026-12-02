import { bucketOf, type CountBucket } from '@/engine/starMap/countScale';
import { formatAge } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import { FAINT_DOT } from './plain';
import type { DotStyle, HeatSpot, LayerData, LegendEntry } from './types';

export const NO_VALUE = FAINT_DOT;

export function bucketDot(buckets: readonly CountBucket[], value = 0, ring?: string): DotStyle {
  const step = bucketOf(value, buckets);
  return {
    fill: buckets[step].color,
    r: 2 + step * 0.55,
    glow: step >= buckets.length - 2,
    ring,
  };
}

export function bucketHeat(buckets: readonly CountBucket[], value = 0): HeatSpot | null {
  const step = bucketOf(value, buckets);
  return value > 0 ? { color: buckets[step].color, step } : null;
}

export function bucketLegend(buckets: readonly CountBucket[]): LegendEntry[] {
  return buckets.map((b) => ({ color: b.color, label: b.label }));
}

export function ageNote(window: string) {
  return (data: LayerData<unknown>, t: Translate, now: number): string =>
    t('travel.starMap.ageNote', {
      window: t(window),
      age: data.fetchedAt ? formatAge(now - data.fetchedAt.getTime(), t) : '',
    });
}
