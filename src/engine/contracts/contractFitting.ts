import type { EftSlotLookup } from '@/engine/fittings/eftLoader';
import type { HullSlotCounts } from '@/engine/fittings/fitCurrency';
import { placeLooseItems, type LooseItem } from '@/engine/fittings/linkLoader';
import type { LoadParts } from '@/engine/fittings/load';

export interface ContractFittingItem {
  typeId: number;
  quantity: number;
  isIncluded: boolean;
}

export interface ContractFittingData {
  slotByTypeId: EftSlotLookup;
  isShip: (typeId: number) => boolean;
  hullSlots: (typeId: number) => HullSlotCounts | null;
}

export type ContractFittingParts = Extract<LoadParts, { hullTypeId: number }>;

const HULL_RACKS = ['high', 'medium', 'low', 'rig'] as const;

export function inferContractFitting(
  items: readonly ContractFittingItem[],
  data: ContractFittingData
): ContractFittingParts | null {
  const included = items.filter((item) => item.isIncluded && item.quantity > 0);
  const hulls = included.filter((item) => data.isShip(item.typeId));
  if (hulls.length !== 1 || hulls[0].quantity !== 1) return null;
  const hullTypeId = hulls[0].typeId;
  const slots = data.hullSlots(hullTypeId);
  if (slots === null) return null;

  const loose: LooseItem[] = [];
  const wanted: HullSlotCounts = { high: 0, medium: 0, low: 0, rig: 0 };
  let moduleCount = 0;
  for (const { typeId, quantity } of included) {
    if (typeId === hullTypeId) continue;
    const rack = data.slotByTypeId[typeId];
    if (rack === 'subsystem') return null;
    if (rack !== undefined && rack !== 'drone') {
      wanted[rack] += quantity;
      moduleCount += quantity;
    }
    loose.push({ typeId, quantity });
  }
  if (moduleCount === 0) return null;
  if (HULL_RACKS.some((rack) => wanted[rack] > slots[rack])) return null;

  const parts = placeLooseItems(hullTypeId, loose, data.slotByTypeId);
  return parts.hullTypeId === null || parts.unresolved.length > 0 ? null : parts;
}
