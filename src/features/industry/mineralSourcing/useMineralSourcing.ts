import { useCallback, useMemo } from 'react';
import type { BuildPlanRecord } from '@/db';
import type { OreStack } from '@/engine/industry/oreDecision';
import type { BuyableOre, OreOrdering, OrePurchase } from '@/engine/industry/oreBuyPlan';
import { sourceMinerals, summarizeSourcing } from '@/engine/industry/mineralSourcing';
import { filterStockByScope } from '@/engine/industry/ownedStock';
import { NO_CHARACTER_MODIFIERS, refiningEfficiency } from '@/engine/industry/characterModifiers';
import { loadCompressedOreTypeIds, loadReprocessing, loadTypes } from '@/sde/loadSde';
import { getHubPrices } from '@/market/prices';
import type { TradeHub } from '@/market/hubs';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { idSetKey } from '@/lib/idSetKey';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { loadCharacterModifiers } from '@/features/character/characterModifiers';
import { loadTypeNames } from '@/features/character/typeNames';
import { useRefiningSetup } from '@/features/refining/useRefiningSetup';
import { loadDepthPrices } from '../depthPriceLoader';
import type { CorpOwnedStockState } from '../corpOwnedStock';
import { useOwnedStockSnapshot } from '../useDetectedOwnedStock';
import { EMPTY_OWNED_STOCK_SNAPSHOT } from '../ownedStockDetection';
import { usePlanStockDetection } from '../usePlanOwnedStock';

interface OreRecipe {
  typeId: number;
  compressed: boolean;
  portionSize: number;
  materials: { typeId: number; quantity: number }[];
  specialisationSkillId: number | undefined;
  unitVolume: number;
}

export interface OwnedOre {
  typeId: number;
  owned: number;
  unitsUsed: number;
  outputs: Record<number, number>;
  included: boolean;
  where: string;
  morePlaces: number;
  sellsFor: number | null;
}

async function loadOreData(wanted: ReadonlySet<number>, characterId: number | null) {
  const [reprocessing, compressedByRaw, types, modifiers] = await Promise.all([
    loadReprocessing(),
    loadCompressedOreTypeIds(),
    loadTypes(),
    characterId === null
      ? Promise.resolve(NO_CHARACTER_MODIFIERS)
      : loadCharacterModifiers(characterId, Date.now()),
  ]);
  const compressed = new Set(Object.values(compressedByRaw));
  const recipes: OreRecipe[] = [];
  for (const typeId of new Set([...Object.keys(compressedByRaw).map(Number), ...compressed])) {
    const entry = reprocessing[String(typeId)];
    if (!entry || !entry.materials.some((m) => wanted.has(m.typeID))) continue;
    recipes.push({
      typeId,
      compressed: compressed.has(typeId),
      portionSize: entry.portionSize,
      materials: entry.materials.map((m) => ({ typeId: m.typeID, quantity: m.quantity })),
      specialisationSkillId: entry.specialisationSkillID,
      unitVolume: types[String(typeId)]?.volume ?? 0,
    });
  }
  const ids = [
    ...new Set([
      ...wanted,
      ...recipes.flatMap((r) => [r.typeId, ...r.materials.map((m) => m.typeId)]),
    ]),
  ];
  const mineralVolume: Record<number, number> = {};
  for (const id of wanted) mineralVolume[id] = types[String(id)]?.volume ?? 0;
  return { recipes, ids, mineralVolume, modifiers, names: await loadTypeNames(ids) };
}

export function useMineralSourcing({
  needs,
  hub,
  ordering,
  excluded,
  plan,
  corpOwnedStock,
  priced = true,
}: {
  needs: Readonly<Record<number, number>>;
  hub: TradeHub;
  ordering: OreOrdering;
  excluded: ReadonlySet<number>;
  plan: Pick<BuildPlanRecord, 'includeCorpAssets' | 'ownedStockScope'>;
  corpOwnedStock: CorpOwnedStockState;
  priced?: boolean;
}) {
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const { setup } = useRefiningSetup();
  const { stationRate, taxRate } = setup;
  const needsKey = JSON.stringify(Object.entries(needs).sort());
  const mineralKey = idSetKey(Object.keys(needs).map(Number));

  const oreLoader = useCallback(
    () => loadOreData(new Set(Object.keys(needs).map(Number)), characterId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mineralKey, characterId]
  );
  const ore = useKeyedLoad(
    mineralKey === '' ? null : `${mineralKey}|${characterId}`,
    oreLoader
  );
  const data = ore.data;

  const priceLoader = useCallback(() => getHubPrices(hub, data?.ids ?? []), [hub, data?.ids]);
  const priceLoad = useKeyedLoad(data ? `${hub.id}|${data.ids.join(',')}` : null, priceLoader);
  const prices = priceLoad.data;

  const oreIds = useMemo(() => data?.recipes.map((r) => r.typeId) ?? [], [data]);
  const snapshot = useOwnedStockSnapshot();
  const { detectedStock, detection } = usePlanStockDetection(
    plan,
    oreIds,
    snapshot,
    corpOwnedStock
  );

  const market = useMemo(() => {
    if (!data || !prices) return null;
    const sellNow: Record<number, number> = {};
    const listed: Record<number, number> = {};
    for (const id of data.ids) {
      const price = prices.get(id);
      if (price?.buyMax && price.buyMax > 0) sellNow[id] = price.buyMax;
      if (price?.sellMin && price.sellMin > 0) listed[id] = price.sellMin;
    }
    const efficiency = (r: OreRecipe) =>
      refiningEfficiency(data.modifiers, r.specialisationSkillId, stationRate);
    const buyable: BuyableOre[] = data.recipes
      .filter((r) => r.compressed)
      .map((r) => ({ ...r, efficiency: efficiency(r), unitPrice: listed[r.typeId] ?? null }));
    const stacks: OreStack[] = data.recipes.flatMap((r) => {
      const units = detection.scopedQuantityFor(r.typeId);
      if (units < r.portionSize) return [];
      return [
        {
          ...r,
          units,
          efficiency: efficiency(r),
          rawUnitPrice: sellNow[r.typeId] ?? Number.MAX_SAFE_INTEGER,
        },
      ];
    });
    return { sellNow, listed, buyable, stacks };
  }, [data, prices, stationRate, detection]);

  const sourcing = useMemo(
    () =>
      market
        ? sourceMinerals({
            needs,
            owned: market.stacks.filter((s) => !excluded.has(s.typeId)),
            ores: market.buyable,
            ordering,
            mineralPrices: market.sellNow,
          })
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [market, needsKey, excluded, ordering]
  );

  const wanted = useMemo(
    () =>
      new Map<number, number>(
        sourcing
          ? [
              ...sourcing.route.purchases.map((p) => [p.typeId, p.units] as const),
              ...Object.entries(sourcing.remaining).map(([id, q]) => [Number(id), q] as const),
            ]
          : []
      ),
    [sourcing]
  );
  const wantedKey = [...wanted].map(([id, q]) => `${id}:${q}`).join(',');
  const depthLoader = useCallback(
    () => loadDepthPrices(hub, wanted),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hub, wantedKey]
  );
  const depthLoad = useKeyedLoad(
    priced && wanted.size > 0 ? `${hub.id}|${wantedKey}` : null,
    depthLoader
  );
  const depth = depthLoad.data;
  const pricing = depthLoad.status === 'loading';

  const unitCost = useCallback(
    (p: OrePurchase) => {
      const walk = depth?.get(p.typeId);
      return walk ? walk.avg : p.cost / p.units;
    },
    [depth]
  );

  const mineralCost = useMemo(() => {
    const cost: Record<number, number> = {};
    for (const key of Object.keys(needs)) {
      const id = Number(key);
      const price = depth?.get(id)?.avg ?? market?.listed[id];
      if (price) cost[id] = price;
    }
    return cost;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsKey, depth, market]);

  const summary =
    sourcing && market && data
      ? summarizeSourcing({
          sourcing,
          mineralCost,
          mineralSellNow: market.sellNow,
          mineralVolume: data.mineralVolume,
          oreCost: (p) => unitCost(p) * p.units,
          reprocessingTaxRate: taxRate,
        })
      : null;

  const ownedOres: OwnedOre[] = useMemo(() => {
    if (!market || !sourcing) return [];
    const scoped = filterStockByScope(detectedStock, plan.ownedStockScope);
    const uses = new Map(sourcing.owned.map((u) => [u.typeId, u]));
    return market.stacks.map((stack) => {
      const use = uses.get(stack.typeId);
      const placements = scoped.get(stack.typeId)?.placements ?? [];
      const price = market.sellNow[stack.typeId];
      return {
        typeId: stack.typeId,
        owned: stack.units,
        unitsUsed: use?.unitsUsed ?? 0,
        outputs: use?.outputs ?? {},
        included: !excluded.has(stack.typeId),
        where: placements[0] ? detection.locationLabelFor(placements[0]) : '',
        morePlaces: Math.max(0, placements.length - 1),
        sellsFor: price && use ? price * use.unitsUsed : null,
      };
    });
  }, [market, sourcing, detectedStock, plan.ownedStockScope, excluded, detection]);

  return {
    failed: ore.status === 'failed' || priceLoad.status === 'failed',
    retry: () => {
      ore.retry();
      priceLoad.retry();
    },
    ready: !!(data && sourcing && summary) && snapshot !== EMPTY_OWNED_STOCK_SNAPSHOT,
    sourcing,
    summary,
    ownedOres,
    pricing,
    shortage: (typeId: number) => {
      const walk = depth?.get(typeId);
      return walk && !walk.covered ? { listed: walk.listed, need: walk.need } : null;
    },
    incompleteCharacters: detection.incompleteCharacters,
    name: (id: number) => data?.names.get(id) ?? `#${id}`,
  };
}
