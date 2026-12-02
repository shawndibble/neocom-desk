import { JUMP_BUCKETS } from '@/engine/starMap/countScale';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { ageNote, bucketDot, bucketHeat, bucketLegend } from './layerParts';
import { defineLayer } from './types';
import { useLayerFeed } from './useLayerFeed';

async function load() {
  const { jumps, fetchedAt } = await loadSystemActivity();
  if (jumps === null) throw new Error('system jumps unavailable');
  return { values: jumps, fetchedAt };
}

export default defineLayer<number>({
  id: 'jumps',
  order: 30,
  labelKey: 'travel.starMap.layer.jumps',
  useData: () => useLayerFeed(load),
  dot: (_s, v) => bucketDot(JUMP_BUCKETS, v),
  figure: (_s, v) => (v ? { text: String(v) } : null),
  heat: (_s, v) => bucketHeat(JUMP_BUCKETS, v),
  legend: () => bucketLegend(JUMP_BUCKETS),
  ageNote: ageNote('travel.starMap.lastHour'),
});
