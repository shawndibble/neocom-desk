import type { Contract } from '@/esi/endpoints';
import { contractAmount } from '@/features/character/contractAmount';
import { contractIssuer } from '@/features/character/contractCounterparty';

export interface ContractsSummary {
  outstanding: number;
  toReceive: number;
  toPay: number;
  collateralLocked: number;
}

export function summarizeContracts(
  rows: readonly Contract[],
  ownerOf: (contract: Contract) => number | null
): ContractsSummary {
  const summary: ContractsSummary = { outstanding: 0, toReceive: 0, toPay: 0, collateralLocked: 0 };
  for (const contract of rows) {
    if (contract.status === 'in_progress' && contract.type === 'courier') {
      summary.collateralLocked += contract.collateral ?? 0;
    }
    if (contract.status !== 'outstanding') continue;
    summary.outstanding += 1;
    const owner = ownerOf(contract);
    if (owner === null) continue;
    const amount = contractAmount(contract) ?? 0;
    const issuedByOwner = contractIssuer(contract).id === owner || contract.issuer_id === owner;
    const issuerReceives = contract.type !== 'courier';
    if (issuedByOwner === issuerReceives) summary.toReceive += amount;
    else summary.toPay += amount;
  }
  return summary;
}
