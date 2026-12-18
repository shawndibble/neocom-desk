import { describe, expect, it } from 'vitest';
import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';
import { lowestBuyNowAsks } from './buyNowAsk';

const NOW = 1_000;

function offer(over: Partial<PublicContractOfferRow>): PublicContractOfferRow {
  return {
    contractId: 1,
    regionId: 10000002,
    locationId: 60003760,
    typeId: 100,
    price: 500,
    isAuction: false,
    quantity: 1,
    lineCount: 1,
    dateExpired: NOW + 1,
    ...over,
  };
}

describe('lowestBuyNowAsks', () => {
  it('takes the cheapest each-price per type, blueprints included', () => {
    const asks = lowestBuyNowAsks(
      [
        offer({ price: 900, isBlueprintCopy: true, me: 10, te: 20, runs: 5 }),
        offer({ contractId: 2, price: 700, me: 0, te: 0 }),
        offer({ contractId: 3, typeId: 200, price: 40, quantity: 4 }),
      ],
      NOW
    );
    expect(asks.get(100)).toBe(700);
    expect(asks.get(200)).toBe(10);
  });

  it('skips bids, expired, wanted-item and bundle contracts', () => {
    const asks = lowestBuyNowAsks(
      [
        offer({ price: 10, isAuction: true }),
        offer({ contractId: 2, price: 10, dateExpired: NOW }),
        offer({ contractId: 3, price: 10, requestsItems: true }),
        offer({ contractId: 4, price: 10, lineCount: 3 }),
        offer({ contractId: 5, price: 800, isAuction: true, buyout: 600 }),
      ],
      NOW
    );
    expect(asks.get(100)).toBe(600);
  });
});
