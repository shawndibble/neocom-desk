import { bucketOf, type CountBucket } from '@/engine/starMap/countScale';
import { conditionalFetch, GLOBAL_CACHE_CHARACTER_ID, loadWithCache } from '@/esi/cache';
import type { EsiResult } from '@/esi/client';
import { loadSystemActivity, type SystemActivity } from '@/features/route/routeSafetyData';
import { formatAge } from '@/lib/age';
import type { Translate } from '@/lib/translate';
import { DANGER_COLOR } from '../canvasKit';
import { FAINT_DOT } from './plain';
import {
  defineLayer,
  type DotStyle,
  type HeatSpot,
  type LayerData,
  type LegendEntry,
  type MapLayer,
} from './types';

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

export async function loadGlobalCached<T>(
  key: string,
  endpoint: (options: { etag?: string }) => Promise<EsiResult<T>>
) {
  const { fetchLive, conditional } = conditionalFetch(endpoint);
  const result = await loadWithCache(GLOBAL_CACHE_CHARACTER_ID, key, fetchLive, { conditional });
  if (result === null) throw new Error(`${key} unavailable`);
  return result;
}

export function countLayer<T>({
  id,
  order,
  labelKey,
  buckets,
  pick,
  count,
  pods,
}: {
  id: string;
  order: number;
  labelKey: string;
  buckets: readonly CountBucket[];
  pick: (activity: SystemActivity) => ReadonlyMap<number, T> | null;
  count: (value: T) => number;
  pods?: (value: T) => number;
}): MapLayer {
  const n = (v: T | undefined) => (v === undefined ? 0 : count(v));
  const p = (v: T | undefined) => (v === undefined || !pods ? 0 : pods(v));
  const countText = (v: T | undefined) => (p(v) > 0 ? `${n(v) - p(v)}+${p(v)}` : String(n(v)));
  return defineLayer<T>({
    id,
    order,
    labelKey,
    load: async () => {
      const activity = await loadSystemActivity();
      const values = pick(activity);
      if (values === null) throw new Error(`${id} unavailable`);
      return { values, fetchedAt: activity.fetchedAt };
    },
    dot: (_s, v) => bucketDot(buckets, n(v), p(v) > 0 ? DANGER_COLOR : undefined),
    figure: (_s, v) => (n(v) > 0 ? { text: countText(v) } : null),
    badge: (_s, v) => ({ text: countText(v) }),
    heat: (_s, v) => bucketHeat(buckets, n(v)),
    legend: (_data, t) => [
      ...bucketLegend(buckets),
      ...(pods ? [{ color: DANGER_COLOR, ring: true, label: t('travel.starMap.podKill') }] : []),
    ],
    ageNote: ageNote('travel.starMap.lastHour'),
  });
}
