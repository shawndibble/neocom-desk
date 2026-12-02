import { SHIP_KILL_BUCKETS } from '@/engine/starMap/countScale';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import type { SystemKills } from '@/engine/route/routeSafety';
import { DANGER_COLOR } from '../canvasKit';
import { ageNote, bucketDot, bucketHeat, bucketLegend } from './layerParts';
import { defineLayer } from './types';
import { useLayerFeed } from './useLayerFeed';

const total = (v: SystemKills | undefined) => (v ? v.shipKills + v.podKills : 0);

async function load() {
  const { kills, fetchedAt } = await loadSystemActivity();
  if (kills === null) throw new Error('system kills unavailable');
  return { values: kills, fetchedAt };
}

export default defineLayer<SystemKills>({
  id: 'shipKills',
  order: 10,
  labelKey: 'travel.starMap.layer.shipKills',
  useData: () => useLayerFeed(load),
  dot: (_s, v) =>
    bucketDot(SHIP_KILL_BUCKETS, total(v), v && v.podKills > 0 ? DANGER_COLOR : undefined),
  figure: (_s, v) =>
    v && total(v) > 0
      ? { text: v.podKills > 0 ? `${v.shipKills}+${v.podKills}` : String(v.shipKills) }
      : null,
  heat: (_s, v) => bucketHeat(SHIP_KILL_BUCKETS, total(v)),
  legend: (_data, t) => [
    ...bucketLegend(SHIP_KILL_BUCKETS),
    { color: DANGER_COLOR, ring: true, label: t('travel.starMap.podKill') },
  ],
  ageNote: ageNote('travel.starMap.lastHour'),
});
