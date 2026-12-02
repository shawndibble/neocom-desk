import { NPC_KILL_BUCKETS } from '@/engine/starMap/countScale';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { ageNote, bucketDot, bucketHeat, bucketLegend } from './layerParts';
import { defineLayer } from './types';
import { useLayerFeed } from './useLayerFeed';

async function load() {
  const { kills, fetchedAt } = await loadSystemActivity();
  if (kills === null) throw new Error('system kills unavailable');
  return { values: new Map([...kills].map(([id, k]) => [id, k.npcKills])), fetchedAt };
}

export default defineLayer<number>({
  id: 'npcKills',
  order: 20,
  labelKey: 'travel.starMap.layer.npcKills',
  useData: () => useLayerFeed(load),
  dot: (_s, v) => bucketDot(NPC_KILL_BUCKETS, v),
  figure: (_s, v) => (v ? { text: String(v) } : null),
  heat: (_s, v) => bucketHeat(NPC_KILL_BUCKETS, v),
  legend: () => bucketLegend(NPC_KILL_BUCKETS),
  ageNote: ageNote('travel.starMap.lastHour'),
});
