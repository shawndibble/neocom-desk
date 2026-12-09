import type { Contract, ContractBid, ContractItem } from '@/esi/endpoints';
import { isFinishedContractStatus } from '@/engine/contracts/contractStatus';

export interface SoldContractOffer {
  contractId: number;
  quantity: number;
  unitPrice: number;
  soldAt: string;
}

export function couldBeSoldContract(contract: Contract, characterId: number): boolean {
  return (
    contract.issuer_id === characterId &&
    !contract.for_corporation &&
    (contract.type === 'item_exchange' || contract.type === 'auction') &&
    isFinishedContractStatus(contract.status)
  );
}

function salePrice(contract: Contract, bids: readonly ContractBid[] | undefined): number {
  if (contract.type === 'auction') {
    return bids && bids.length > 0 ? Math.max(...bids.map((b) => b.amount)) : 0;
  }
  return contract.price ?? 0;
}

function soldAt(contract: Contract): string {
  return contract.date_completed ?? contract.date_issued;
}

export function soldContractOffers(input: {
  contracts: readonly Contract[];
  itemsByContract: ReadonlyMap<number, readonly ContractItem[]>;
  bidsByContract: ReadonlyMap<number, readonly ContractBid[]>;
  characterId: number;
  typeId: number;
  linkedContractIds: ReadonlySet<number>;
}): SoldContractOffer[] {
  const offers: SoldContractOffer[] = [];
  for (const contract of input.contracts) {
    if (!couldBeSoldContract(contract, input.characterId)) continue;
    if (input.linkedContractIds.has(contract.contract_id)) continue;
    const items = input.itemsByContract.get(contract.contract_id);
    if (!items || items.length === 0) continue;
    if (!items.every((i) => i.is_included && i.type_id === input.typeId)) continue;
    const price = salePrice(contract, input.bidsByContract.get(contract.contract_id));
    const quantity = items.reduce((sum, i) => sum + i.quantity, 0);
    if (price <= 0 || quantity <= 0) continue;
    offers.push({
      contractId: contract.contract_id,
      quantity,
      unitPrice: price / quantity,
      soldAt: soldAt(contract),
    });
  }
  return offers.sort((a, b) => Date.parse(b.soldAt) - Date.parse(a.soldAt));
}
