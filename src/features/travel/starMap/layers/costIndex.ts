import { COUNT_STEPS, rangeBuckets, type CountBucket } from '@/engine/starMap/countScale';
import { costIndexEligibility } from '@/engine/industry/costIndexEligibility';
import { jobFee } from '@/engine/industry/jobCost';
import { regionalJobTaxPct } from '@/engine/industry/regionalTax';
import { FACILITY_PRESETS, type IndustryActivity } from '@/engine/industry/types';
import { formatCostIndex } from '@/features/industry/format';
import { loadSystemCostIndexFeed } from '@/features/industry/marketData';
import { loadNpcIndustrySystems } from '@/market/industryFacilities';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import { ageNote, bucketDot, bucketLegend, NO_VALUE } from './layerParts';
import { defineLayer, type Feed, type MapLayer } from './types';

const BUCKET_STEPS = [2, 4, 6, 7, 8].map((step) => COUNT_STEPS[step]);

export const COST_INDEX_BUCKETS = rangeBuckets(
  [0, 0.02, 0.04, 0.07, 0.1],
  BUCKET_STEPS,
  formatCostIndex
);

export const NPC_JOB_FEE_BUCKETS = rangeBuckets(
  [0, 0.05, 0.07, 0.1, 0.14],
  BUCKET_STEPS,
  formatCostIndex
);

async function loadManufacturingIndices(): Promise<Feed<number | null>> {
  const feed = await loadSystemCostIndexFeed('manufacturing');
  if (!feed) throw new Error('manufacturing cost index unavailable');
  return feed;
}

async function loadReactionIndices(): Promise<Feed<number | null>> {
  const [feed, systems] = await Promise.all([
    loadSystemCostIndexFeed('reaction'),
    loadSolarSystemsById(),
  ]);
  if (!feed) throw new Error('reaction cost index unavailable');
  if (!systems) throw new Error('solar systems unavailable');
  const eligible = costIndexEligibility('reaction', null);
  const values = new Map<number, number | null>();
  for (const [id, index] of feed.values) {
    values.set(id, eligible(id, systems.get(id)?.security) ? index : null);
  }
  return { values, fetchedAt: feed.fetchedAt };
}

const COST_INDEX_LAYERS = {
  manufacturingCost: {
    activity: 'manufacturing',
    missingKey: 'travel.starMap.noCostIndex',
    load: loadManufacturingIndices,
  },
  reactionCost: {
    activity: 'reaction',
    missingKey: 'travel.starMap.highsecNoReactions',
    load: loadReactionIndices,
  },
} as const satisfies Record<
  string,
  { activity: IndustryActivity; missingKey: string; load: () => Promise<Feed<number | null>> }
>;

type CostIndexLayerId = keyof typeof COST_INDEX_LAYERS;

export function costIndexActivity(layerId: string): IndustryActivity | null {
  return Object.hasOwn(COST_INDEX_LAYERS, layerId)
    ? COST_INDEX_LAYERS[layerId as CostIndexLayerId].activity
    : null;
}

const FEE_PER_UNIT_EIV = 1;

function npcFeeShare(index: number, regionId: number | undefined): number {
  return jobFee(
    FEE_PER_UNIT_EIV,
    index,
    FACILITY_PRESETS.npcStation,
    undefined,
    regionalJobTaxPct(regionId)
  ).total;
}

async function loadNpcJobFees(): Promise<Feed<number | null>> {
  const [feed, npcSystems, systems] = await Promise.all([
    loadSystemCostIndexFeed('manufacturing'),
    loadNpcIndustrySystems(),
    loadSolarSystemsById(),
  ]);
  if (!feed || !npcSystems || !systems) throw new Error('NPC station job fee unavailable');
  const hasNpcStation = costIndexEligibility('manufacturing', npcSystems);
  const values = new Map<number, number | null>();
  for (const [id, index] of feed.values) {
    const system = systems.get(id);
    values.set(
      id,
      hasNpcStation(id, system?.security) ? npcFeeShare(index, system?.regionId) : null
    );
  }
  return { values, fetchedAt: feed.fetchedAt };
}

function percentLayer(
  id: string,
  order: number,
  buckets: readonly CountBucket[],
  missingKey: string,
  load: () => Promise<Feed<number | null>>
): MapLayer {
  return defineLayer<number | null>({
    id,
    order,
    labelKey: `travel.starMap.layer.${id}`,
    load,
    dot: (_s, v) => (v == null ? { fill: NO_VALUE, r: 2 } : bucketDot(buckets, v)),
    figure: (_s, v) => (v == null ? null : { text: formatCostIndex(v) }),
    badge: (_s, v) => (v == null ? null : { text: formatCostIndex(v) }),
    legend: (_data, t) => [...bucketLegend(buckets), { color: NO_VALUE, label: t(missingKey) }],
    ageNote: ageNote('travel.starMap.currentWindow'),
  });
}

export function costIndexLayer(id: CostIndexLayerId, order: number): MapLayer {
  const { missingKey, load } = COST_INDEX_LAYERS[id];
  return percentLayer(id, order, COST_INDEX_BUCKETS, missingKey, load);
}

export function npcJobFeeLayer(order: number): MapLayer {
  return percentLayer(
    'npcJobFee',
    order,
    NPC_JOB_FEE_BUCKETS,
    'travel.starMap.noNpcIndustry',
    loadNpcJobFees
  );
}
