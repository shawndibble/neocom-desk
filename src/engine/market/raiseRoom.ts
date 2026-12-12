import { modifyOrderFee } from '@/engine/industry/fees';
import { undercutPrice } from './priceTick';
import type { CompetingOrder } from './undercut';

export interface OrderFeeRates {
  brokerPct: number;
  taxPct: number;
  advancedBrokerRelationsLevel: number;
}

export interface RaiseRoom {
  price: number;
  netGain: number;
}

export function raiseRoom(
  mine: { orderId: number; price: number; locationId: number; volumeRemain: number },
  competitors: readonly CompetingOrder[],
  ownOrderIds: ReadonlySet<number>,
  rates: OrderFeeRates
): RaiseRoom | null {
  let nextAsk = Infinity;
  for (const c of competitors) {
    if (c.isBuyOrder || c.locationId !== mine.locationId) continue;
    if (c.orderId === mine.orderId || ownOrderIds.has(c.orderId)) continue;
    if (c.price <= mine.price) return null;
    nextAsk = Math.min(nextAsk, c.price);
  }
  const price = undercutPrice(nextAsk);
  if (price === null || price <= mine.price) return null;
  const extra = (price - mine.price) * mine.volumeRemain * (1 - rates.taxPct / 100);
  const fee = modifyOrderFee(
    mine.price * mine.volumeRemain,
    price * mine.volumeRemain,
    rates.brokerPct,
    rates.advancedBrokerRelationsLevel
  );
  const netGain = extra - fee;
  return netGain > 0 ? { price, netGain } : null;
}
