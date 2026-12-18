import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';
import { buyoutOf, offerUnitPrice } from '@/engine/contracts/contractSearch';

export function lowestBuyNowAsks(
  offers: readonly PublicContractOfferRow[],
  now: number = Date.now()
): Map<number, number> {
  const lowest = new Map<number, number>();
  for (const row of offers) {
    if (row.requestsItems || row.dateExpired <= now) continue;
    if (row.isAuction && buyoutOf(row) === null) continue;
    const ask = offerUnitPrice(row, null);
    if (ask === undefined || !(ask > 0)) continue;
    const best = lowest.get(row.typeId);
    if (best === undefined || ask < best) lowest.set(row.typeId, ask);
  }
  return lowest;
}
