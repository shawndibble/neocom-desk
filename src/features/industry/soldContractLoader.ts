import type { ContractBid, ContractItem } from '@/esi/endpoints';
import {
  contractSoldAt,
  couldBeSoldContract,
  holdsOnlyType,
  soldContractOffers,
  type SoldContractOffer,
} from '@/engine/industry/soldContracts';
import { loadContractsWithArchive } from '@/features/character/contracts';
import { loadContractItemsDetailed } from '@/features/character/contractItems';
import { loadContractBids } from '@/features/character/contractBids';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';

const MAX_SOLD_CONTRACT_READS = 60;

export interface SoldContractLoad {
  offers: SoldContractOffer[];
  incomplete: boolean;
}

export async function loadSoldContractOffers(
  characterId: number,
  typeId: number,
  linkedContractIds: ReadonlySet<number>
): Promise<SoldContractLoad> {
  const loaded = await loadContractsWithArchive(characterId);
  const contracts = (loaded.cached?.data ?? [])
    .filter((c) => couldBeSoldContract(c, characterId) && !linkedContractIds.has(c.contract_id))
    .sort((a, b) => Date.parse(contractSoldAt(b)) - Date.parse(contractSoldAt(a)))
    .slice(0, MAX_SOLD_CONTRACT_READS);

  const itemsByContract = new Map<number, ContractItem[]>();
  const bidsByContract = new Map<number, ContractBid[]>();
  let incomplete = loaded.cached === null;
  await mapWithConcurrencyLimit(contracts, ESI_FANOUT_CONCURRENCY, async (contract) => {
    const items = (await loadContractItemsDetailed(characterId, contract.contract_id)).result?.data;
    if (!items) {
      incomplete = true;
      return;
    }
    itemsByContract.set(contract.contract_id, items);
    if (contract.type !== 'auction' || !holdsOnlyType(items, typeId)) return;
    const bids = (await loadContractBids(characterId, contract.contract_id))?.data;
    if (bids) bidsByContract.set(contract.contract_id, bids);
    else incomplete = true;
  });

  return {
    offers: soldContractOffers({
      contracts,
      itemsByContract,
      bidsByContract,
      characterId,
      typeId,
      linkedContractIds,
    }),
    incomplete,
  };
}
