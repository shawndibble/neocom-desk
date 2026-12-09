import type { ContractBid, ContractItem } from '@/esi/endpoints';
import { couldBeSoldContract, soldContractOffers } from '@/engine/industry/soldContracts';
import type { SoldContractOffer } from '@/engine/industry/soldContracts';
import { loadContractsWithArchive } from '@/features/character/contracts';
import { loadContractItemsDetailed } from '@/features/character/contractItems';
import { loadContractBids } from '@/features/character/contractBids';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';

export const MAX_SOLD_CONTRACT_READS = 60;

export async function loadSoldContractOffers(
  characterId: number,
  typeId: number,
  linkedContractIds: ReadonlySet<number>
): Promise<SoldContractOffer[]> {
  const loaded = await loadContractsWithArchive(characterId);
  const contracts = (loaded.cached?.data ?? [])
    .filter((c) => couldBeSoldContract(c, characterId) && !linkedContractIds.has(c.contract_id))
    .sort(
      (a, b) =>
        Date.parse(b.date_completed ?? b.date_issued) -
        Date.parse(a.date_completed ?? a.date_issued)
    )
    .slice(0, MAX_SOLD_CONTRACT_READS);

  const itemsByContract = new Map<number, ContractItem[]>();
  const bidsByContract = new Map<number, ContractBid[]>();
  await mapWithConcurrencyLimit(contracts, ESI_FANOUT_CONCURRENCY, async (contract) => {
    const items = (await loadContractItemsDetailed(characterId, contract.contract_id)).result?.data;
    if (!items) return;
    itemsByContract.set(contract.contract_id, items);
    const sameItemOnly =
      items.length > 0 && items.every((i) => i.is_included && i.type_id === typeId);
    if (contract.type !== 'auction' || !sameItemOnly) return;
    const bids = (await loadContractBids(characterId, contract.contract_id))?.data;
    if (bids) bidsByContract.set(contract.contract_id, bids);
  });

  return soldContractOffers({
    contracts,
    itemsByContract,
    bidsByContract,
    characterId,
    typeId,
    linkedContractIds,
  });
}
