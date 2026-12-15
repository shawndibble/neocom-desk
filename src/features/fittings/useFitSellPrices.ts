import { useCallback, useMemo } from 'react';
import {
  fitSellPrice,
  type FitSellPrice,
  type HubSides,
  type ItemCounts,
} from '@/engine/fittings/fitSellPrice';
import { useHubFor } from '@/features/market/hub';
import { scaleHubPrices } from '@/features/market/hubPricesAtPercent';
import { usePricePercentFor } from '@/features/market/pagePricePercents';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

export type HubPriceLoader = (
  hub: TradeHub,
  typeIds: readonly number[]
) => Promise<ReadonlyMap<number, HubSides>>;

export function useFitSellPrices(
  items: ReadonlyMap<string, ItemCounts> | null,
  hubPrices: HubPriceLoader
): { hub: TradeHub; percent: number; prices: ReadonlyMap<string, FitSellPrice> } {
  const { hubId, hydrated } = useHubFor('fittings');
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const percent = usePricePercentFor('fittings');

  const typeIds = useMemo(() => {
    const ids = new Set<number>();
    for (const counts of items?.values() ?? []) for (const [typeId] of counts) ids.add(typeId);
    return [...ids].sort((a, b) => a - b);
  }, [items]);
  const load = useCallback(() => hubPrices(hub, typeIds), [hubPrices, hub, typeIds]);
  const loaded = useKeyedLoad(
    typeIds.length === 0 ? null : `${hub.id}:${typeIds.join(',')}`,
    load,
    !hydrated
  ).data;

  const prices = useMemo(() => {
    const priced = new Map<string, FitSellPrice>();
    if (items === null || loaded === undefined) return priced;
    const atPercent = scaleHubPrices(loaded, percent);
    for (const [key, counts] of items) {
      const price = fitSellPrice(counts, atPercent);
      if (price !== null) priced.set(key, price);
    }
    return priced;
  }, [items, loaded, percent]);

  return { hub, percent, prices };
}
