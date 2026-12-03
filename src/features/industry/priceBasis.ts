import { buyOrderMaterialPrices } from '@/engine/industry/buyOrderPrices';
import type { HubPrices, MaterialPriceBasis } from '@/engine/industry/types';
import type { BuildPlanRecord } from '@/db';
import { hubPricesAtPercent } from '@/features/market/hubPricesAtPercent';
import { DEFAULT_PRICE_PERCENT, isValidPricePercent } from '@/features/market/pricePercent';
import type { MarketSnapshot } from './marketData';

export function materialPriceBasisOf(stored: string | undefined): MaterialPriceBasis {
  return stored === 'buy' ? 'buy' : 'sell';
}

const buyOrderPriceCache = new WeakMap<HubPrices, Map<number, HubPrices>>();

function cachedBuyOrderPrices(buyPrices: HubPrices, feePct: number): HubPrices {
  let byFee = buyOrderPriceCache.get(buyPrices);
  if (!byFee) {
    byFee = new Map();
    buyOrderPriceCache.set(buyPrices, byFee);
  }
  let prices = byFee.get(feePct);
  if (!prices) {
    prices = buyOrderMaterialPrices(buyPrices, feePct);
    byFee.set(feePct, prices);
  }
  return prices;
}

export function materialPricesFor(
  snapshot: Pick<MarketSnapshot, 'hubPrices' | 'hubBuyPrices'> | null,
  basis: MaterialPriceBasis | undefined,
  feePct = 0
): HubPrices {
  if (!snapshot) return {};
  return materialPriceBasisOf(basis) === 'buy'
    ? cachedBuyOrderPrices(snapshot.hubBuyPrices, feePct)
    : snapshot.hubPrices;
}

export function materialPricePctOf(stored: number | undefined): number {
  return stored !== undefined && stored > 0 && isValidPricePercent(stored)
    ? stored
    : DEFAULT_PRICE_PERCENT;
}

export function planMaterialPrices(
  plan: Pick<BuildPlanRecord, 'materialPriceBasis' | 'materialPricePct'>,
  snapshot: Pick<MarketSnapshot, 'hubPrices' | 'hubBuyPrices'> | null,
  feePct: number,
  depthPrices?: HubPrices
): HubPrices {
  const base = materialPricesFor(snapshot, plan.materialPriceBasis, feePct);
  const priced =
    depthPrices && materialPriceBasisOf(plan.materialPriceBasis) === 'sell'
      ? { ...base, ...depthPrices }
      : base;
  return hubPricesAtPercent(priced, materialPricePctOf(plan.materialPricePct));
}
