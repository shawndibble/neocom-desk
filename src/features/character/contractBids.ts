import { getCharacterContractBids, type ContractBid } from '@/esi/endpoints';
import { conditionalFetch, loadWithCache, STALE_AFTER, type CachedResult } from '@/esi/cache';

export function contractBidsCacheKey(contractId: number): string {
  return `contract-bids:${contractId}`;
}

export function loadContractBids(
  characterId: number,
  contractId: number
): Promise<CachedResult<ContractBid[]> | null> {
  const { fetchLive, conditional } = conditionalFetch((options) =>
    getCharacterContractBids(characterId, contractId, options)
  );
  return loadWithCache(characterId, contractBidsCacheKey(contractId), fetchLive, {
    staleAfterMs: STALE_AFTER.static,
    conditional,
  });
}
