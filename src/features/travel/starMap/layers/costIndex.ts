import { COUNT_STEPS, percentBuckets } from '@/engine/starMap/countScale';
import { costIndexEligibility } from '@/engine/industry/costIndexEligibility';
import type { IndustryActivity } from '@/engine/industry/types';
import { formatCostIndex } from '@/features/industry/format';
import { loadSystemCostIndexFeed } from '@/features/industry/marketData';
import { loadNpcIndustrySystems } from '@/market/industryFacilities';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { ageNote, bucketDot, bucketLegend, NO_VALUE } from './layerParts';
import { defineLayer, type Feed, type MapLayer } from './types';

export const COST_INDEX_BUCKETS = percentBuckets(
  [0, 0.02, 0.04, 0.07, 0.1],
  [2, 4, 6, 7, 8].map((step) => COUNT_STEPS[step]),
  formatCostIndex
);

const COST_INDEX_LAYERS = {
  manufacturingCost: { activity: 'manufacturing', ineligibleKey: 'travel.starMap.noNpcIndustry' },
  reactionCost: { activity: 'reaction', ineligibleKey: 'travel.starMap.highsecNoReactions' },
} as const satisfies Record<string, { activity: IndustryActivity; ineligibleKey: string }>;

type CostIndexLayerId = keyof typeof COST_INDEX_LAYERS;

export function costIndexActivity(layerId: string): IndustryActivity | null {
  return Object.hasOwn(COST_INDEX_LAYERS, layerId)
    ? COST_INDEX_LAYERS[layerId as CostIndexLayerId].activity
    : null;
}

async function loadCostIndexValues(activity: IndustryActivity): Promise<Feed<number | null>> {
  const [feed, npcSystems, systems] = await Promise.all([
    loadSystemCostIndexFeed(activity),
    activity === 'reaction' ? Promise.resolve(null) : loadNpcIndustrySystems(),
    loadSolarSystemsById(),
  ]);
  if (!feed || !systems || (activity !== 'reaction' && !npcSystems)) {
    throw new Error(`${activity} cost index unavailable`);
  }
  const eligible = costIndexEligibility(activity, npcSystems);
  const values = new Map<number, number | null>();
  for (const [id, index] of feed.values) {
    values.set(id, eligible(id, systems.get(id)?.security) ? index : null);
  }
  return { values, fetchedAt: feed.fetchedAt };
}

export function costIndexLayer(id: CostIndexLayerId, order: number): MapLayer {
  const { activity, ineligibleKey } = COST_INDEX_LAYERS[id];
  return defineLayer<number | null>({
    id,
    order,
    labelKey: `travel.starMap.layer.${id}`,
    load: () => loadCostIndexValues(activity),
    dot: (_s, v) => (v == null ? { fill: NO_VALUE, r: 2 } : bucketDot(COST_INDEX_BUCKETS, v)),
    figure: (_s, v) => (v == null ? null : { text: formatCostIndex(v) }),
    legend: (_data, t) => [
      ...bucketLegend(COST_INDEX_BUCKETS),
      { color: NO_VALUE, label: t(ineligibleKey) },
    ],
    ageNote: ageNote('travel.starMap.currentWindow'),
  });
}
