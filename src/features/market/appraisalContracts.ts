import { lowestBuyNowAsks } from '@/engine/contracts/buyNowAsk';
import type { AppraisalUnmatched } from '@/engine/market/appraisalMatch';
import type { AppraisalPasteEntry } from '@/engine/market/appraisalPaste';
import {
  loadOfferIndex,
  loadOffersForTypes,
} from '@/features/contractSearch/publicContractOfferIndex';
import { loadTypes } from '@/sde/loadSde';

export interface ContractOnlyLine {
  typeId: number;
  name: string;
  quantity: number;
}

export interface AppraisalContracts {
  contractOnly: ContractOnlyLine[];
  unmatched: AppraisalUnmatched[];
  asks: ReadonlyMap<number, number>;
}

const NONE: Omit<AppraisalContracts, 'unmatched'> = { contractOnly: [], asks: new Map() };

async function typesByName(
  names: ReadonlySet<string>
): Promise<Map<string, { typeId: number; name: string }>> {
  const types = await loadTypes();
  const found = new Map<string, { typeId: number; name: string }>();
  for (const id in types) {
    const key = types[id].name.toLowerCase();
    if (names.has(key) && !found.has(key))
      found.set(key, { typeId: Number(id), name: types[id].name });
  }
  return found;
}

export async function loadAppraisalContracts(
  matchedTypeIds: readonly number[],
  unmatched: readonly AppraisalUnmatched[],
  entries: readonly Pick<AppraisalPasteEntry, 'name' | 'quantity'>[]
): Promise<AppraisalContracts> {
  const quantities = new Map<string, number>();
  for (const { name, quantity } of entries) {
    const key = name.trim().toLowerCase();
    quantities.set(key, (quantities.get(key) ?? 0) + quantity);
  }
  try {
    const index = await loadOfferIndex();
    if (!index) return { ...NONE, unmatched: [...unmatched] };
    const byName = await typesByName(new Set(unmatched.map((line) => line.name.toLowerCase())));
    const contractOnly: ContractOnlyLine[] = [];
    const stillUnmatched: AppraisalUnmatched[] = [];
    for (const line of unmatched) {
      const type = byName.get(line.name.toLowerCase());
      if (type && index.types.has(type.typeId)) {
        contractOnly.push({ ...type, quantity: quantities.get(line.name.toLowerCase()) ?? 1 });
      } else {
        stillUnmatched.push(line);
      }
    }
    const wanted = new Set(
      [...matchedTypeIds, ...contractOnly.map((line) => line.typeId)].filter((typeId) =>
        index.types.has(typeId)
      )
    );
    const rows = wanted.size === 0 ? [] : ((await loadOffersForTypes(index, wanted)) ?? []);
    return { contractOnly, unmatched: stillUnmatched, asks: lowestBuyNowAsks(rows) };
  } catch {
    return { ...NONE, unmatched: [...unmatched] };
  }
}
