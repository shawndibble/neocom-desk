import type { TradeHub } from '@/market/hubs';
import { DEFAULT_PRICE_PERCENT, parsePricePercentParam } from './pricePercent';

export interface RepriceChoice {
  hubId: TradeHub['id'];
  percentText: string;
}

export function repriceChoice(hubId: TradeHub['id'], percent: number): RepriceChoice {
  return { hubId, percentText: String(percent) };
}

export function percentOf(choice: RepriceChoice): number {
  return parsePricePercentParam(choice.percentText) ?? DEFAULT_PRICE_PERCENT;
}
